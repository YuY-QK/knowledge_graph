// 预习：家长挑几个、先查前面牢不牢；孩子看讲解、动手、试两道、写下哪里没看懂；上完课转成做题。SHOTS=目录 时另存截图
import { join } from 'node:path';
import {
  appServer, button, dialog, enterParent, failWrites, firstRun, landed, openTitled, panel, prepare, tab, toMap, user,
} from './app-lib.mjs';
import { chromium, inspect, report } from './lib.mjs';

const DOUBT = '“找因数” 1是不是因数';
const SIZES = [[1180, 820], [820, 1180], [390, 800]];
const route = (page) => page.locator('.route-page');
const rail = (page) => page.getByRole('list', { name: '今天的几步' }).getByRole('listitem');
const sheetStep = (page, name) => dialog(page).getByRole('tab', { name: new RegExp(`^${name}`) });
const row = (page, title) => panel(page).locator('.task').filter({ hasText: '预习' }).filter({ hasText: title });
/** 对错都行，随便答一个 */
async function reply(page) {
  const done = button(dialog(page), '填好了');
  if (!(await done.count())) return dialog(page).getByRole('group', { name: '选项' }).getByRole('button').first().click();
  for (let i = 0; i < 4 && (await dialog(page).getByText(/^(试对了！|正确答案是)/).count()) === 0; i++) {
    await button(dialog(page), '1').click();
    await done.click();
  }
}
/** 学习记录、错题、任务各有几条：预习不应该让它们变多 */
const counts = (page) => page.evaluate(() => new Promise((resolve) => {
  const opening = indexedDB.open('kg');
  opening.onsuccess = () => {
    const reading = opening.result.transaction('records').objectStore('records').getAll();
    reading.onsuccess = () => {
      opening.result.close();
      const all = reading.result.filter((one) => !one.deleted);
      resolve(['event', 'mistake', 'task'].map((type) => all.filter((one) => one.type === type).length).join('/'));
    };
  };
}));

await report('预习检查', async (add) => {
  const expect = (ok, what) => ok || add(what);
  const server = await appServer('prep');
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 })).newPage();
    await prepare(page, add);
    const look = async (name) => {
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        for (const problem of await page.evaluate(inspect)) add(`${name} ${width}×${height}：${problem}`);
        if (process.env.SHOTS) {
          await page.waitForTimeout(350);
          await page.screenshot({ path: join(process.env.SHOTS, `${name}-${width}.png`) });
        }
      }
      await page.setViewportSize({ width: 1180, height: 820 });
    };
    const text = async (scope) => (await scope.innerText()).replace(/\s+/g, '');

    await page.goto(server.base);
    // 五年级上册刚学完
    await firstRun(page, { name: '小宝', grade: 5, ticks: ['小数乘整数'] });
    await enterParent(page);
    await tab(page, '孩子').click();
    await button(panel(page), '学到哪了：数学').click();
    const last = await dialog(page).locator('optgroup[label="五年级上册"] option').last().innerText();
    await dialog(page).getByLabel(/^现在学到哪了/).selectOption({ label: last.trim() });
    await button(dialog(page), '存好').click();
    await dialog(page).waitFor({ state: 'detached' });
    await tab(page, '待办').click();
    await look('家长-没布置');

    // 挑：默认是还没学的下一册，最多 5 个
    await button(panel(page), '布置预习').click();
    expect((await dialog(page).getByLabel('哪一册').locator('option:checked').innerText()).trim() === '五年级下册', '五上学完了，应该默认从五年级下册挑');
    const box = (title) => dialog(page).getByLabel(title, { exact: true });
    for (const title of ['分数的意义', '因数和倍数', '2和5的倍数的特征', '3的倍数的特征', '奇数和偶数']) await box(title).check();
    expect(await box('质数和合数').isDisabled(), '挑够 5 个，别的应该不能再勾');
    for (const title of ['奇数和偶数', '3的倍数的特征']) await box(title).uncheck();
    await look('家长-挑');
    await dialog(page).getByRole('button', { name: '挑了 3 个，看看前面牢不牢' }).click();
    await dialog(page).getByText(/^前面要先会的，这 \d 个还不牢$/).waitFor();
    await look('家长-查前面');
    // 只留一个要补的
    const ticks = dialog(page).locator('.pick-today input');
    for (let i = await ticks.count() - 1; i > 0; i--) await ticks.nth(i).uncheck();
    const mend = (await dialog(page).locator('.pick-today b').first().innerText()).trim();
    await failWrites(page, true);
    await button(dialog(page), '布置 3 个预习，先补 1 个').click();
    await dialog(page).getByText(/没有存成功/).waitFor();
    await failWrites(page, false);
    await button(dialog(page), '布置 3 个预习，先补 1 个').click();
    await dialog(page).waitFor({ state: 'detached' });
    await panel(page).getByRole('heading', { name: '预习（3）' }).waitFor();
    expect((await panel(page).locator('.task').filter({ hasText: '做题' }).filter({ hasText: mend }).count()) === 1, `要先补的“${mend}”应该布置成做题`);
    await look('家长-布置好');

    // 孩子的路线：预习排在最后，不让孩子一天预习好几个，也不再自动往前学新的
    await user(page, '小宝').click();
    await route(page).waitFor();
    const steps = await rail(page).locator('b').allInnerTexts();
    expect(steps.at(-1) === '预习' && steps.filter((one) => one === '预习').length === 1, `预习应该在最后，只有一个：${steps}`);
    expect(!steps.includes('学一颗新星'), `有预习时不应该再自动学新的：${steps}`);
    await look('孩子-路线');
    await toMap(page);
    await look('孩子-首页');
    await panel(page).getByRole('region', { name: '预习' }).getByText('因数和倍数').waitFor();

    // 卡片上也能开始
    await openTitled(page, '因数和倍数');
    await panel(page).getByText('要预习的，还没上课').waitFor();
    await look('孩子-卡片');
    const before = await counts(page);
    await button(panel(page), '开始预习').click();
    await sheetStep(page, '补').waitFor();
    await look('预习-先补');
    await button(dialog(page), '直接看新的').click();
    await dialog(page).getByRole('heading', { name: '知识讲解' }).waitFor();
    await look('预习-看');
    await button(dialog(page), '看完了，去动手').click();
    await look('预习-动手');
    await button(dialog(page), '打开操作台').click();
    await dialog(page).locator('iframe').waitFor();
    await button(dialog(page), '关闭').click();
    await button(dialog(page), '试一试').click();
    await look('预习-试');
    await reply(page);
    await look('预习-试完一道');
    await button(dialog(page), '下一题').click();
    await reply(page);
    await button(dialog(page), '试完了，最后一步').click();
    await dialog(page).getByLabel(/^写一句想问的/).fill('1是不是因数');
    await dialog(page).getByLabel('找因数', { exact: true }).check();
    await look('预习-问');
    // 没交就关掉，写的还在
    await button(dialog(page), '关闭').click();
    await button(panel(page), '开始预习').click();
    await sheetStep(page, '问').click();
    expect((await dialog(page).getByLabel(/^写一句想问的/).inputValue()) === DOUBT, '没交就关掉，写的应该还在');
    await failWrites(page, true);
    await button(dialog(page), '记下来，预习好了').click();
    await dialog(page).getByText(/没有存成功/).waitFor();
    await failWrites(page, false);
    await button(dialog(page), '记下来，预习好了').click();
    await dialog(page).getByRole('heading', { name: '预习好了！' }).waitFor();
    await look('预习-好了');
    await button(dialog(page), '好的').click();
    expect((await counts(page)) === before, '预习不应该留下学习记录、错题和任务');
    expect(await page.locator('.star-map .nd.unlearned[data-node="factor"]').count() === 1, '预习完星星不应该变');
    await panel(page).getByText(`没看懂：${DOUBT}`).waitFor();
    await button(panel(page), '再预习一遍').waitFor();

    // 一天一个：预习过了，路线里这一步就是做完的，不再加
    await user(page, '小宝').click();
    await route(page).waitFor();
    expect((await rail(page).evaluateAll((all) => all.map((one) => one.className))).at(-1) === 'done', '预习过了，路线里应该是做完的');

    // 家长看得到没看懂的；上完课转成做题
    await enterParent(page);
    await row(page, '因数和倍数').getByText(`没看懂：${DOUBT}`).waitFor();
    await look('家长-预习好了');
    await button(panel(page), '学过了：因数和倍数').click();
    await panel(page).getByText('「因数和倍数」算学过了，也布置了做题').waitFor();
    await panel(page).getByRole('heading', { name: '预习（2）' }).waitFor();
    await look('家长-学过了');
    await landed(page);
    expect(await page.locator('.star-map .nd.ready[data-node="factor"]').count() === 1, '学过了应该变成待点亮');
    // 撤回
    await button(panel(page), '撤回预习：分数的意义').click();
    await panel(page).getByRole('heading', { name: '预习（1）' }).waitFor();

    // 路线里开始预习，做完回到路线
    await user(page, '小宝').click();
    await route(page).waitFor();
    expect((await rail(page).locator('b').allInnerTexts()).at(-1) === '预习', '还有没预习的，应该还排着一个');
    expect((await text(route(page))).includes('2和5的倍数的特征'), '排的应该是下一个没预习的');
  } finally {
    await browser.close();
    await server.remove();
  }
});
