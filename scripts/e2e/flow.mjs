// 从空库开始完整走一遍：第一次使用、家长布置、孩子做题、断网重开、第二个孩子
import { join } from 'node:path';
import { chromium, report } from './lib.mjs';
import {
  landed,
  answer, answerText, appServer, backToMap, button, dialog, enterParent, fillKid, finishQuiz, nextButton, openCard, panel, toMap, PIN, prepare,
  quizButton, startQuiz, saveLearned, step, tab, typePin, asKid, user, viewKid,
} from './app-lib.mjs';

const viewport = { width: 1180, height: 820 };
const NODE = '10以内的加法';

const heading = (page) => panel(page).locator('h2').first().innerText();
const star = (page, id) => page.locator(`[data-node="${id}"]`);
const spoken = (page) => page.evaluate(() => window.spoken);
/** 焦点会在画面更新后才移过去，等一下再看 */
const focused = (page, text) =>
  page.waitForFunction((want) => document.activeElement?.textContent === want, text, { timeout: 2000 }).then(() => true, () => false);

async function setup(page, expect) {
  await button(page, '添加孩子').click();
  await dialog(page).getByRole('heading', { name: '设置家长密码' }).waitFor();
  await typePin(page, PIN);
  await dialog(page).getByRole('heading', { name: '再输一次' }).waitFor();
  await typePin(page, '1111');
  await dialog(page).getByText('两次不一样，重新设一个').waitFor();
  // 实体键盘也能输
  await dialog(page).getByRole('status', { name: '已输入 0 位' }).waitFor();
  await page.keyboard.type('25');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('580');
  await dialog(page).getByRole('heading', { name: '再输一次' }).waitFor();
  await typePin(page, PIN);
  await dialog(page).getByRole('heading', { name: '添加孩子' }).waitFor();

  // 中途退出：密码已经设过，直接到孩子资料
  await page.reload();
  await button(page, '添加孩子').click();
  await dialog(page).getByRole('heading', { name: '添加孩子' }).waitFor();
  await button(dialog(page), '下一步：学到哪了').click();
  await dialog(page).getByText('先写个昵称吧').waitFor();
  await dialog(page).getByLabel('昵称（最多 8 个字）').fill('一二三四五六七八九');
  await button(dialog(page), '下一步：学到哪了').click();
  await dialog(page).getByText('昵称最多 8 个字').waitFor();
  await page.mouse.click(5, 5);
  expect(await dialog(page).isVisible(), '有没存的输入时，点外面不应该关');
  await fillKid(page, '小宝', 1);
  expect((await dialog(page).getByRole('checkbox', { checked: true }).count()) === 0, '一年级没有更低年级，不应该预先勾上');
  await saveLearned(page, ['6～10各数的认识', '5以内数的分与合', NODE]);
  await toMap(page);

  expect((await heading(page)) === '小宝，来点亮星星吧', `存完应该到孩子首页：${await heading(page)}`);
  expect((await user(page, '小宝').getAttribute('aria-pressed')) === 'true', '应该是孩子身份，不是家长');
  for (const id of ['count10', 'split10', 'add10']) {
    expect((await star(page, id).getAttribute('class')).includes('ready'), `${id} 应该待点亮`);
  }
}

async function assignByParent(page, expect) {
  await user(page, '家长').click();
  await typePin(page, '1357');
  await dialog(page).getByText('密码不对').waitFor();
  await typePin(page, PIN);
  await tab(page, '待办').click();
  expect((await user(page, '家长').getAttribute('aria-pressed')) === 'true', '顶栏应该标出家长');
  expect((await user(page, '小宝').getAttribute('aria-pressed')) === 'false', '家长模式时孩子不应该还是选中的');

  // 布置、撤回、再布置
  await button(panel(page), `布置做题：${NODE}`).click();
  await button(panel(page), `已布置做题：${NODE}`).waitFor();
  expect(await button(panel(page), `已布置做题：${NODE}`).isDisabled(), '布置过的按钮应该不能再点');
  await button(panel(page), `撤回：${NODE}`).click();
  await button(panel(page), `布置做题：${NODE}`).click();
  await button(panel(page), `撤回：${NODE}`).waitFor();
  expect((await panel(page).getByRole('button', { name: /^撤回/ }).count()) === 1, '任务应该只有一个');

  // 家长的知识卡片
  await button(panel(page), '5以内数的分与合').click();
  expect((await heading(page)) === '5以内数的分与合', '从清单点名字没有打开卡片');
  await step(page, '练').click();
  expect((await quizButton(page).count()) === 0, '家长不能做题');
  expect((await panel(page).getByRole('button', { name: '听一听' }).count()) === 0, '家长的卡片不需要“听一听”');
  await button(panel(page), '标记没学').click();
  await button(panel(page), '标记学过').waitFor();
  expect((await star(page, 'split10').getAttribute('class')).includes('unlearned'), '标记没学后星图没有变');
  await button(panel(page), '标记学过').click();
  await button(panel(page), '标记没学').waitFor();
  await step(page, '补').click();
  await button(panel(page), '找根源').click();
  await panel(page).getByRole('list', { name: '可能的根源' }).getByRole('button', { name: /^布置做题/ }).first().waitFor();
  await tab(page, '待办').click();
  await button(panel(page), `撤回：${NODE}`).waitFor();
}

async function firstQuiz(page, expect) {
  await asKid(page, '小宝');
  expect((await heading(page)) === '小宝，还有 1 个任务', `布置后首页不对：${await heading(page)}`);
  await page.evaluate(() => (window.spoken = []));
  await button(panel(page), '开始').click();
  await dialog(page).locator('.question').waitFor();
  expect((await spoken(page)).length === 1, `一年级打开做题应该读第一题：${await spoken(page)}`);
  await button(dialog(page), '再听一遍').click();
  expect((await spoken(page)).length === 2, '“再听一遍”没有读');
  await page.mouse.click(5, 5);
  expect(await dialog(page).isVisible(), '做题时点外面不应该关');

  // 第一题故意错
  const typed = (await button(dialog(page), '填好了').count()) > 0;
  const right = await answer(page, false);
  await dialog(page).getByText(`正确答案是 ${right}`).waitFor();
  // 抽到自己填的题时，没有选项可标
  expect((await dialog(page).getByText(typed ? '✗ 你填的' : '✗ 你选的').count()) === 1, '答错的要有叉号');
  expect((await dialog(page).getByText('✓ 正确答案').count()) === (typed ? 0 : 1), '要标出正确答案');
  expect((await dialog(page).getByRole('group', { name: '选项' }).locator('button:enabled').count()) === 0, '选了以后不能改');
  expect(await focused(page, '再来一道同类的'), '焦点应该在“再来一道同类的”');
  expect((await spoken(page)).at(-1) === `正确答案是 ${right}`, '答完应该读出对错');
  await nextButton(page).click();
  expect((await spoken(page)).length === 4, '补的题应该自动读');
  await dialog(page).getByText('再来一道同类的，做对就补回来了').waitFor();
  await answer(page, false);
  expect(await focused(page, '下一题'), '只补一道，补错了就去下一题');
  await nextButton(page).click();
  expect((await spoken(page)).length === 6, '下一题应该自动读');
  expect((await dialog(page).getByText('再来一道同类的').count()) === 0, '到了下一题不应该还说是补题');
  await answer(page);
  await nextButton(page).click();
  await answer(page);
  await nextButton(page).click();

  await dialog(page).getByRole('heading', { name: '答对了 2 道，还差一点点' }).waitFor();
  await dialog(page).getByText('做错的题已经记下来了').waitFor();
  const roots = dialog(page).getByRole('list', { name: '可能的根源' });
  expect((await roots.getByRole('listitem').count()) >= 1, '没通过应该列出根源');
  expect((await star(page, 'add10').locator('.badge').textContent()) === '2', '错题数应该是 2');

  await button(dialog(page), '再做一次').click();
  await dialog(page).locator('.question').waitFor();
  await finishQuiz(page);
  await dialog(page).getByRole('heading', { name: `「${NODE}」亮起来了！` }).waitFor();
  await dialog(page).getByText('3 道全对，大约 2 天后再复习一次。').waitFor();
  await dialog(page).getByText('一年级上册还差 28 颗就学完了').waitFor();
  await backToMap(page).click();
  expect((await star(page, 'add10').getAttribute('class')).includes('lit'), '星星应该点亮');
  expect((await star(page, 'add10').locator('.badge').count()) === 0, '全对后错题应该订正');
  expect((await panel(page).getByText('✓ 完成了').count()) === 1, '任务应该完成');
  expect((await heading(page)) === '小宝，今天的任务都做完啦', `首页标题不对：${await heading(page)}`);
}

async function rootJump(page, expect) {
  // 中途关掉：做错的照记
  await openCard(page, 'add10');
  await startQuiz(page);
  await answer(page, false);
  await button(dialog(page), '关闭').click();
  await dialog(page).waitFor({ state: 'detached' });
  await step(page, '补').click();
  await panel(page).getByText('这里有 1 道错题').waitFor();
  // 从结果页点根源跳过去
  await startQuiz(page);
  await finishQuiz(page, [1]);
  const first = dialog(page).getByRole('list', { name: '可能的根源' }).getByRole('button').first();
  const name = (await first.getAttribute('aria-label')).split('，')[0];
  await first.click();
  await dialog(page).waitFor({ state: 'detached' });
  expect((await heading(page)) === name, `点根源没有跳过去：${await heading(page)}`);
}

/** 没人勾过的，孩子自己也能点亮；做错的当场补对就算数 */
async function lightByKid(page, expect) {
  await openCard(page, 'add9');
  expect((await star(page, 'add9').getAttribute('class')).includes('unlearned'), '9加几应该还没学');
  await startQuiz(page);
  await answer(page, false);
  await nextButton(page).click();
  await answer(page);
  await dialog(page).getByText('补对了！').waitFor();
  await nextButton(page).click();
  for (let i = 0; i < 2; i++) {
    await answer(page);
    await nextButton(page).click();
  }
  await dialog(page).getByRole('heading', { name: '「9加几」亮起来了！' }).waitFor();
  await dialog(page).getByText('做错的也补对了').waitFor();
  expect((await star(page, 'add9').getAttribute('class')).includes('lit'), '补对以后应该点亮');
  expect((await star(page, 'add9').locator('.badge').count()) === 0, '当场补对的不应该再标错题');
  const next = dialog(page).getByRole('button', { name: /^下一颗：/ });
  const title = (await next.innerText()).replace('下一颗：', '');
  await next.click();
  await dialog(page).waitFor({ state: 'detached' });
  expect((await heading(page)) === title, `“下一颗”没有打开那张卡片：${await heading(page)}`);
}

async function secondKid(page, expect) {
  await enterParent(page);
  await tab(page, '孩子').click();
  await button(panel(page), '添加孩子').click();
  await fillKid(page, '大宝', 5);
  expect((await dialog(page).getByLabel('平均分（等分）', { exact: true }).isChecked()) === true, '低年级的应该默认勾上');
  expect((await dialog(page).getByLabel('通分', { exact: true }).isChecked()) === false, '本年级的不应该默认勾上');
  // 选“学到这里”，前面的一起勾上，后面的不动；改选靠前的，后面的跟着去掉
  const upTo = dialog(page).getByLabel(/^现在学到哪了/);
  const ticked = (title) => dialog(page).getByLabel(title, { exact: true }).isChecked();
  await upTo.selectOption({ label: '约分' });
  expect(await ticked('9加几'), '低年级的应该全部列出来并勾上');
  expect((await ticked('约分')) && (await ticked('因数和倍数')) && !(await ticked('分数加减混合运算')), '选了“约分”，应该只勾到约分');
  await upTo.selectOption({ label: '因数和倍数' });
  expect((await ticked('因数和倍数')) && !(await ticked('约分')), '改选靠前的，后面的应该去掉');
  await button(dialog(page), '五年级下册全选').click();
  await button(dialog(page), '五年级下册全不选').click();
  await saveLearned(page);
  await tab(page, '孩子').waitFor();
  // “孩子”页只显示选中的那个，每科一块；切换孩子只在上面，内容和设置是共用的，不显示
  const card = (name) => panel(page).locator('.card', { has: page.getByRole('heading', { name, exact: true }) }).locator('p');
  const headings = () => panel(page).locator('.kid-cards h4').allInnerTexts();
  await card('大宝').waitFor();
  expect((await card('大宝').innerText()) === '五年级', '新添加的孩子应该选中，年级不对');
  expect((await headings()).join() === '大宝,数学,科学,英语,语文', `五年级应该有四科：${await headings()}`);
  await viewKid(page, '小宝');
  expect((await headings()).join() === '小宝,数学,科学', `一年级没有英语，也不能有大宝：${await headings()}`);
  expect((await card('数学').innerText()).includes('亮着 2 · 待点亮 2'), `小宝的进度变了：${await card('数学').innerText()}`);
  for (const name of ['内容', '设置']) {
    await tab(page, name).click();
    expect((await panel(page).getByRole('group', { name: '看哪个孩子' }).count()) === 0, `“${name}”是共用的，不应该能切换孩子`);
  }
  await tab(page, '孩子').click();
  await viewKid(page, '大宝');
  const unlearned = async (id) => (await star(page, id).getAttribute('class')).includes('unlearned');
  expect(!(await unlearned('share')), '看大宝时应该是大宝的星图');
  await viewKid(page, '小宝');
  expect(await unlearned('share'), '看小宝时应该是小宝的星图');
  await tab(page, '孩子').waitFor();

  // 改年级后原来的进度保留，低年级的先勾上
  await button(panel(page), '改昵称和年级').click();
  await dialog(page).getByLabel('年级').selectOption('2');
  await button(dialog(page), '存好').click();
  await dialog(page).getByRole('heading', { name: '小宝的数学学到哪了' }).waitFor();
  expect(await dialog(page).getByLabel(NODE, { exact: true }).isChecked(), '原来学过的应该还勾着');
  await button(dialog(page), '关闭').click();
  await button(panel(page), '改昵称和年级').click();
  await dialog(page).getByLabel('年级').selectOption('1');
  await button(dialog(page), '存好').click();
  await dialog(page).getByRole('heading', { name: '小宝的数学学到哪了' }).waitFor();
  await button(dialog(page), '关闭').click();

  // 五年级的星图放不下全图：布置了任务再切过去，要对准那颗星
  await viewKid(page, '大宝');
  await button(panel(page), '学到哪了：数学').click();
  await saveLearned(page, ['异分母分数加减法']);
  await tab(page, '待办').click();
  await panel(page).getByText(/还有 \d+ 个没列出来/).waitFor();
  await openCard(page, 'fdiff');
  await step(page, '练').click();
  await button(panel(page), '布置做题：异分母分数加减法').click();
  await tab(page, '待办').click();
  await button(panel(page), '撤回：异分母分数加减法').waitFor();
  await asKid(page, '大宝');
  await landed(page);
  const at = await star(page, 'fdiff').locator('.core').boundingBox();
  const map = await page.locator('.star-map').boundingBox();
  expect(at.y > map.y && at.y + at.height < map.y + map.height, '切到孩子时，星图应该对准有任务的星星');
  await enterParent(page);
  await button(panel(page), '撤回：异分母分数加减法').click();
  await tab(page, '设置').click();

  // 设置：关掉自动读题
  await button(panel(page).getByRole('group', { name: '一、二年级自动读题' }), '关').click();
  await panel(page).getByText('数据只存在这台设备上').waitFor();
  await asKid(page, '大宝');
  expect((await heading(page)) === '大宝，来点亮星星吧', '大宝不应该有小宝的任务');
  await asKid(page, '小宝');
  await page.evaluate(() => (window.spoken = []));
  await openCard(page, 'add10');
  await startQuiz(page);
  await dialog(page).locator('.question').waitFor();
  expect((await spoken(page)).length === 0, '关掉自动读题后不应该读');
  await button(dialog(page), '关闭').click();
}

await report('完整流程检查', async (add) => {
  const app = await appServer('flow');
  const expect = (ok, what) => ok || add(what);
  let context;
  const launch = async (offline) => {
    context = await chromium.launchPersistentContext(join(app.temp, 'profile'), { viewport, offline });
    const page = context.pages()[0] ?? (await context.newPage());
    await prepare(page, add);
    await page.goto(app.base);
    return page;
  };
  try {
    let page = await launch(false);
    await setup(page, expect);
    await assignByParent(page, expect);
    await firstQuiz(page, expect);
    await rootJump(page, expect);
    await lightByKid(page, expect);

    // 断网、停服务器、关掉浏览器再打开
    await page.evaluate(() => navigator.serviceWorker.ready);
    await enterParent(page);
    await button(panel(page), `布置做题：${NODE}`).click();
    await button(panel(page), `撤回：${NODE}`).waitFor();
    await asKid(page, '小宝');
    await context.close();
    await app.stop();
    page = await launch(true);
    await toMap(page);
    await page.locator('.panel h2').waitFor();
    expect((await heading(page)) === '小宝，还有 1 个任务', `断网重开后数据不对：${await heading(page)}`);
    await button(panel(page), '开始').click();
    await answerText(page);
    await finishQuiz(page);
    await dialog(page).getByRole('heading', { name: /记得更牢了/ }).waitFor();
    await backToMap(page).click();
    expect((await star(page, 'add10').getAttribute('class')).includes('lit'), '断网做题后应该点亮');

    await app.restart();
    await context.setOffline(false);
    await secondKid(page, expect);
  } finally {
    await context?.close();
    await app.remove();
  }
});
