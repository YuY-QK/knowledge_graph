// 讲一讲和错题：当面讲、写下来、断网也能交、家长评价、记错题找根源。全部通过界面操作
import { readFileSync } from 'node:fs';
import { chromium, report } from './lib.mjs';
import {
  answer, appServer, button, dialog, drafts, enterParent, failWrites, fillKid, firstRun, nextButton, openCard, panel, PIN, prepare, saveLearned, step, tab, toMap,
  typePin, asKid, user, viewKid,
} from './app-lib.mjs';

const NODE = '10以内的加法';
const ID = 'add10';
/** 有知识讲解的，参考讲解就是它，一栏一段 */
const LESSON = JSON.parse(readFileSync(new URL('../../packages/content/lessons.json', import.meta.url), 'utf8'))[ID].lesson;
const SAVE_FAILED = '没有存成功，请再试一次';

const star = (page, id = ID) => page.locator(`[data-node="${id}"]`);
const classes = (page, id) => star(page, id).getAttribute('class');
const home = (page) => panel(page).locator('.kid-home');
const review = (page, name) => panel(page).getByRole('button', { name: new RegExp(`^${name}`) });

/** 一年级：不打字，断网，也能交给家长 */
async function talk(page, expect) {
  await openCard(page, ID);
  await page.evaluate(() => (window.spoken = []));
  await step(page, '讲').click();
  await panel(page).getByRole('list', { name: '关键词提示' }).waitFor();
  expect((await panel(page).getByText('参考讲解').count()) === 0, '没讲过，卡片上不应该有参考讲解');
  await button(panel(page), '开始讲').click();
  await dialog(page).getByRole('heading', { name: `当一回小老师，讲讲「${NODE}」。` }).waitFor();
  expect((await page.evaluate(() => window.spoken)).length === 1, '一年级打开讲一讲应该自动读');
  expect((await button(dialog(page), '当面讲给家长听').getAttribute('aria-pressed')) === 'true', '一年级应该默认当面讲');
  expect((await dialog(page).getByRole('textbox').count()) === 0, '当面讲不应该有输入框');
  expect((await dialog(page).getByRole('list', { name: '关键词提示' }).getByRole('listitem').count()) > 0, '讲之前应该有关键词提示');
  expect((await dialog(page).getByText('参考讲解').count()) === 0, '没讲完不应该看得到参考讲解');
  await page.mouse.click(5, 5);
  expect(await dialog(page).isVisible(), '点外面不应该关');
  await page.context().setOffline(true);
  await button(dialog(page), '准备好了，请家长来听').click();
  await dialog(page).getByRole('heading', { name: '去请家长来听吧！' }).waitFor();
  await dialog(page).getByText('讲完了，看看参考讲解').click();
  await dialog(page).getByText(LESSON[0].text).waitFor();
  await dialog(page).getByText('对一对，这几点讲到了吗？').waitFor();
  await page.context().setOffline(false);
  await button(dialog(page), '等一会儿').click();
  await dialog(page).waitFor({ state: 'detached' });
  expect(await button(panel(page), '等家长来听').isDisabled(), '交了以后不能重复交');
  expect((await star(page).locator('.badge.explain').textContent()) === '讲', '星图上应该标着“讲”');
  expect((await star(page).getAttribute('aria-label')).includes('讲解等家长评价'), '读屏也要知道在等评价');
  await asKid(page, '小宝');
  await home(page).getByText(`${NODE}：讲好了，等家长来听`).waitFor();
}

/** 再练练：重新布置，孩子看得到结果和没讲到的几点；再讲一次，讲明白了就点亮 */
async function reviewTwice(page, expect) {
  await user(page, '家长').click();
  await typePin(page, PIN);
  await panel(page).getByRole('heading', { name: '等你评价的讲解（1）' }).waitFor();
  await panel(page).getByText('当面讲', { exact: true }).waitFor();
  const points = panel(page).locator('.reviews .point');
  const total = await points.count();
  const right = button(points.first(), '对');
  await button(points.first(), '错').click();
  await button(points.first(), '错').click();
  expect((await points.locator('[aria-pressed="true"]').count()) === 0, '再点一次应该去掉');
  await right.click();
  await panel(page).locator('.reviews').getByText('参考讲解').waitFor();
  await failWrites(page, true);
  await review(page, '再练练').click();
  await panel(page).getByText(SAVE_FAILED).waitFor();
  await failWrites(page, false);
  expect((await right.getAttribute('aria-pressed')) === 'true', '没存上时，标的对错应该留着');
  await review(page, '再练练').click();
  await panel(page).getByText(`「${NODE}」重新布置了`).waitFor();
  await button(panel(page), `撤回：${NODE}`).waitFor();
  const told = panel(page).locator('.tellings');
  await button(panel(page), '薄弱 1').waitFor();
  expect((await told.innerText()).includes('没讲到：'), '薄弱的应该列出哪几点没讲到');
  expect((await star(page).locator('.badge.explain').count()) === 0, '评价完“讲”应该去掉');

  await asKid(page, '小宝');
  await home(page).getByText(`家长听了你讲的「${NODE}」：还差一点点，再讲一次吧。`).waitFor();
  await button(home(page), '开始').click();
  await dialog(page).getByText('上次这几点还没讲到').waitFor();
  expect((await dialog(page).locator('.missed li').count()) === total - 1, '应该只列没勾的几点');
  await button(dialog(page), '准备好了，请家长来听').click();
  await button(dialog(page), '家长来了').click();
  await typePin(page, PIN);
  await button(panel(page).locator('.reviews .point').last(), '错').click();
  await review(page, '讲得很熟练').click();
  await panel(page).getByText(`「${NODE}」点亮了`).waitFor();
  await button(panel(page), '熟练 1').waitFor();
  await button(panel(page), '薄弱 0').waitFor();
  expect((await told.innerText()).includes('讲错了：'), '讲明白了也要列出讲错的要点');
  expect((await classes(page)).includes('lit'), '讲明白了应该点亮');
  await asKid(page, '小宝');
  await home(page).getByText(`家长听了你讲的「${NODE}」：讲得很熟练，星星亮起来了！`).waitFor();
  await home(page).getByText('✓ 完成了').waitFor();
}

/** 写下来：空的不能交，没交就关要问一声，存不进去时字还在 */
async function write(page, expect) {
  await openCard(page, 'split10');
  await step(page, '讲').click();
  await button(panel(page), '开始讲').click();
  await button(dialog(page), '写下来').click();
  await button(dialog(page), '讲完了，交给家长').click();
  await dialog(page).getByText('先写几句，再交给家长').waitFor();
  const area = dialog(page).getByRole('textbox');
  await area.fill('5 可以分成 2 和 3。\n也可以分成 1 和 4。');
  await page.keyboard.press('Escape');
  await dialog(page).getByRole('heading', { name: '写的还没交，要关掉吗？' }).waitFor();
  await button(dialog(page), '接着写').click();
  expect((await area.inputValue()).includes('1 和 4'), '接着写时，写过的字应该还在');

  // 写到一半应用被关掉、先关掉：再打开都能接着写；说了不要的就没有了
  const reopen = async () => {
    await step(page, '讲').click();
    await button(panel(page), '开始讲').click();
  };
  await page.waitForTimeout(200);
  await page.reload();
  await toMap(page);
  await openCard(page, 'split10');
  await reopen();
  await dialog(page).getByText('上次没写完的还在，可以接着写。').waitFor();
  expect((await area.inputValue()) === '5 可以分成 2 和 3。\n也可以分成 1 和 4。', `刷新以后，写过的字应该还在：${await area.inputValue()}`);
  await button(dialog(page), '关闭').click();
  await button(dialog(page), '先关掉').click();
  await reopen();
  await dialog(page).getByText('上次没写完的还在，可以接着写。').waitFor();
  await button(dialog(page), '关闭').click();
  await button(dialog(page), '不要了').click();
  await reopen();
  await page.waitForTimeout(200);
  expect((await dialog(page).getByRole('textbox').count()) === 0, '说了不要的，不应该再出来');
  await button(dialog(page), '写下来').click();
  await area.fill('5 可以分成 2 和 3。\n也可以分成 1 和 4。');
  await failWrites(page, true);
  await button(dialog(page), '讲完了，交给家长').click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  expect((await area.inputValue()).includes('1 和 4'), '没存上时，写过的字应该还在');
  await failWrites(page, false);
  await button(dialog(page), '讲完了，交给家长').click();
  await button(dialog(page), '等一会儿').click();

  // 家长看得到原文；点错了的可以删掉，星星不变
  await enterParent(page);
  expect((await drafts(page)) === 0, '交了以后，不应该还留着草稿');
  const quote = await panel(page).locator('blockquote').innerText();
  expect(quote === '5 可以分成 2 和 3。\n也可以分成 1 和 4。', `家长看到的和孩子写的不一样：${quote}`);
  await button(panel(page), `讲好了，等你评价：5以内数的分与合`).waitFor();
  await review(page, '孩子点错了').click();
  await panel(page).getByText('「5以内数的分与合」的讲解删掉了').waitFor();
  expect((await classes(page, 'split10')).includes('ready'), '删掉讲解不应该改变星星');

  // 布置讲一讲：不能重复，可以撤回
  await button(panel(page), '布置讲一讲：5以内数的分与合').click();
  await button(panel(page), '撤回：5以内数的分与合').waitFor();
  expect(await button(panel(page), '已布置讲一讲：5以内数的分与合').isDisabled(), '布置过的不能再点');
  expect(await button(panel(page), '布置做题：5以内数的分与合').isEnabled(), '布置了讲一讲，还能布置做题');
  await button(panel(page), '撤回：5以内数的分与合').click();
  await button(panel(page), '布置讲一讲：5以内数的分与合').waitFor();
}

/** 记错题：只列学过的，记下后能直接布置根源；订正、删除 */
async function mistakes(page, expect) {
  const items = panel(page).locator('.card', { has: page.getByRole('button', { name: /^删除：/ }) });
  await openCard(page, ID);
  await step(page, '补').click();
  await button(panel(page), '记错题').click();
  const select = panel(page).getByLabel('哪个知识点');
  expect((await select.inputValue()) === ID, '从卡片点“记错题”，应该先选好这个知识点');
  expect((await select.locator('option:not([disabled])').allInnerTexts()).sort().join() === [NODE, '6～10各数的认识', '5以内数的分与合'].sort().join(), '应该只列学过的');
  await tab(page, '待办').click();
  await tab(page, '错题').click();
  expect((await select.inputValue()) === '', '自己点进错题页，不应该替家长选好');
  await button(panel(page), '记下来，找根源').click();
  await panel(page).getByText('先选一个知识点').waitFor();
  await select.selectOption({ label: NODE });
  await button(panel(page), '试卷').click();
  await panel(page).getByLabel(/^错成了什么/).fill('3 + 4 写成了 8');
  await failWrites(page, true);
  await button(panel(page), '记下来，找根源').click();
  await panel(page).getByText(SAVE_FAILED).waitFor();
  await failWrites(page, false);
  await button(panel(page), '记下来，找根源').click();
  await panel(page).getByText(`记下来了：${NODE}`).waitFor();
  const [note, area] = await Promise.all([panel(page).getByText(`记下来了：${NODE}`).boundingBox(), panel(page).boundingBox()]);
  expect(note.y >= area.y && note.y + note.height <= area.y + area.height, '记完应该看得到“记下来了”');
  expect((await star(page).locator('.badge').textContent()) === '1', '星图上应该有 1 道错题');
  const roots = panel(page).getByRole('list', { name: '可能的根源' });
  await button(roots, '布置做题：5以内数的分与合').click();
  await button(roots, '已布置做题：5以内数的分与合').waitFor();
  await items.first().getByText('3 + 4 写成了 8').waitFor();
  expect((await items.first().innerText()).includes('试卷'), '应该写着从哪里来');

  // 说明可以不写；刚记的在最前面
  await button(panel(page), '再记一笔').click();
  await select.selectOption({ label: '5以内数的分与合' });
  await button(panel(page), '记下来，找根源').click();
  await button(panel(page), '再记一笔').waitFor();
  expect((await items.count()) === 2 && (await items.first().innerText()).includes('5以内数的分与合'), '新的应该在前面');

  // 订正过的排到后面；删除要再问一次
  await button(items.first(), '已订正：5以内数的分与合').click();
  await items.last().getByText('✓ 已订正').waitFor();
  expect((await star(page, 'split10').locator('.badge').count()) === 0, '订正后星图上的数字应该去掉');
  await button(items.last(), '删除：5以内数的分与合').click();
  await button(panel(page), '不删').click();
  expect((await items.count()) === 2, '点“不删”应该还在');
  await button(items.last(), '删除：5以内数的分与合').click();
  await button(panel(page), '删掉这条').click();
  await items.nth(1).waitFor({ state: 'detached' });

  // 找根源：打开卡片，星图标出路径，返回还在错题页
  await button(items.first(), `找根源：${NODE}`).click();
  await panel(page).getByRole('list', { name: '可能的根源' }).waitFor();
  expect((await page.locator('.nd.on-path').count()) > 1, '星图应该标出根源的路径');
  await button(panel(page), '返回').click();
  await button(panel(page), '记下来，找根源').waitFor();

  // 孩子全对一次，错题就算订正
  await asKid(page, '小宝');
  await openCard(page, ID);
  await step(page, '练').click();
  await button(panel(page), '再练一次').click();
  for (let i = 0; i < 3; i++) {
    await answer(page);
    await nextButton(page).click();
  }
  await button(dialog(page), '回星图看看').click();
  expect((await star(page).locator('.badge').count()) === 0, '全对后错题应该订正');
}

/** 两个孩子分开；五年级默认写下来；没学过东西的孩子记不了错题 */
async function secondKid(page, expect) {
  await enterParent(page);
  await tab(page, '孩子').click();
  await button(panel(page), '添加孩子').click();
  await fillKid(page, '大宝', 5);
  await saveLearned(page);
  await asKid(page, '大宝');
  await openCard(page, 'letter');
  await step(page, '讲').click();
  await button(panel(page), '开始讲').click();
  expect((await button(dialog(page), '写下来').getAttribute('aria-pressed')) === 'true', '五年级应该默认写下来');
  await dialog(page).getByRole('textbox').fill('用字母代替数。');
  await button(dialog(page), '讲完了，交给家长').click();
  await dialog(page).getByRole('heading', { name: '写好了，请家长来看吧！' }).waitFor();
  await button(dialog(page), '等一会儿').click();
  await asKid(page, '小宝');
  expect((await home(page).getByText('讲好了').count()) === 0, '别的孩子的讲解不应该出现在这里');
  // 从小宝那里进家长模式，也看得出是大宝在等
  await enterParent(page);
  expect((await panel(page).getByRole('heading', { name: /^等你评价/ }).count()) === 0, '小宝没有等评价的讲解');
  await panel(page).getByRole('button', { name: /^大宝\s?，1 个讲解等你评价$/ }).waitFor();
  // 手机上两个孩子时，“家长”和等评价的个数也要看得到
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 800 });
  const parent = await user(page, '家长').boundingBox();
  expect(parent.x >= 0 && parent.x + parent.width <= 390, `手机上“家长”被挤出屏幕：${Math.round(parent.x)} 到 ${Math.round(parent.x + parent.width)}`);
  await page.setViewportSize(size);
  await viewKid(page, '大宝');
  await review(page, '再练练').click();
  await panel(page).getByText('重新布置了').waitFor();
  expect((await classes(page, 'letter')).includes('ready'), '没学的讲过一次，应该算学过');
  // 一条都没勾，不能当成都没讲到
  await asKid(page, '大宝');
  await home(page).getByText('家长看了你讲的「用字母表示数」：还差一点点，再讲一次吧。').waitFor();
  await button(home(page), '开始').click();
  await dialog(page).getByRole('textbox').waitFor();
  expect((await dialog(page).getByText('上次这几点还没讲到').count()) === 0, '家长没用勾选时，不应该说哪几点没讲到');
  await button(dialog(page), '关闭').click();
  await dialog(page).waitFor({ state: 'detached' });
}

await report('讲一讲和错题检查', async (add) => {
  const app = await appServer('explain');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 820, height: 1180 } })).newPage();
    await prepare(page, add);
    await page.goto(app.base);
    await firstRun(page, { name: '小宝', grade: 1, ticks: ['6～10各数的认识', '5以内数的分与合', NODE] });
    await talk(page, expect);
    await reviewTwice(page, expect);
    await write(page, expect);
    await mistakes(page, expect);
    await secondKid(page, expect);
  } finally {
    await browser?.close();
    await app.remove();
  }
});
