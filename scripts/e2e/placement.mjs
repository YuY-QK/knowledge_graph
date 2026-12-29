// 摸底：第一次使用就能布置；孩子断网做、中途停下再接着做、不说对错；家长看结果、更新星星、再摸一次、撤回
import { readFileSync } from 'node:fs';
import { chromium, inspect, report } from './lib.mjs';
import { appServer, button, dialog, enterParent, failWrites, fillKid, panel, toMap, PIN, prepare, tab, typePin, asKid, user } from './app-lib.mjs';

const SAVE_FAILED = '没有存成功，请再试一次';
const home = (page) => panel(page).locator('.kid-home');
const sheet = (page) => dialog(page).getByRole('heading', { name: '小宝 · 数学摸底' });
const quiz = (page) => dialog(page).getByRole('heading', { name: '摸底 · 看看你会多少' });
const next = (page) => button(dialog(page), '下一题');
const shown = (page) => dialog(page).locator('.question').innerText();
const turn = (page, n) => dialog(page).getByText(`第 ${n} 题`, { exact: true }).waitFor();
const stars = (page) =>
  page.locator('.star-map .nd').evaluateAll((all) => Object.fromEntries(all.map((one) => [one.dataset.node, ['lit', 'ready', 'dim', 'unlearned'].find((state) => one.classList.contains(state))])));

const read = (name) => JSON.parse(readFileSync(new URL(`../../packages/content/${name}.json`, import.meta.url), 'utf8'));
const FIRST = new Set(read('nodes').filter(({ book }) => book.grade === 1 && book.term === 1).map(({ id }) => id));
const squeeze = (text) => text.replace(/\s+/g, '');
const KNOWN = new Map(Object.entries(read('questions')).filter(([id]) => FIRST.has(id)).flatMap(([, all]) => all.filter(({ fill }) => fill).map(({ prompt, answer }) => [squeeze(prompt), answer])));

/** 这个“孩子”会一年级上册的题和一步的加减法，别的都说不会 */
async function reply(page) {
  const prompt = await shown(page);
  const found = /^\s*(\d+)\s*([+−])\s*(\d+)\s*=/.exec(prompt);
  const value = KNOWN.get(squeeze(prompt)) ?? (found && String(found[2] === '+' ? Number(found[1]) + Number(found[3]) : found[1] - found[3]));
  if (!value) {
    await button(dialog(page), '这个我不会').click();
    return false;
  }
  const blank = dialog(page).getByRole('group', { name: '把答案填在空格里' });
  if (await blank.count()) {
    for (const digit of value) await button(dialog(page), digit).click();
    await button(dialog(page), '填好了').click();
  } else {
    await dialog(page).getByRole('group', { name: '选项' }).getByRole('button', { name: value, exact: true }).click();
    await next(page).click();
  }
  return true;
}

/** 第一次使用：不勾学到哪了，直接布置摸底 */
async function begin(page, expect) {
  await button(page, '添加孩子').click();
  await typePin(page, PIN);
  await dialog(page).getByRole('heading', { name: '再输一次' }).waitFor();
  await typePin(page, PIN);
  await fillKid(page, '小宝', 1);
  await button(dialog(page), '先不勾，让孩子做题摸底').click();
  await sheet(page).waitFor();
  expect((await dialog(page).getByLabel('从哪一册考起').locator('option:checked').innerText()) === '一年级上册', '应该默认从一年级上册考起');
  await dialog(page).getByText('最多做 12 道题，大约 6 分钟').waitFor();
  await dialog(page).getByLabel('从哪一册考起').selectOption({ label: '一年级下册' });
  await failWrites(page, true);
  await button(dialog(page), '布置给小宝').click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  await failWrites(page, false);
  await button(dialog(page), '布置给小宝').click();
  await dialog(page).getByText('布置好了').waitFor();
  await button(dialog(page), '知道了').click();
  await dialog(page).waitFor({ state: 'detached' });
  await toMap(page);
  await home(page).getByRole('heading', { name: '小宝，还有 1 个任务' }).waitFor();
}

/** 断网做；存不上能再试；关掉再打开接着做；全程不说对错 */
async function take(page, expect) {
  await page.context().setOffline(true);
  await button(home(page), '开始').click();
  await quiz(page).waitFor();
  expect((await page.evaluate(() => window.spoken.length)) > 0, '一年级应该自动读题');
  await turn(page, 1);
  await page.mouse.click(5, 5);
  expect(await dialog(page).isVisible(), '点外面不应该关');
  const first = await shown(page);
  await failWrites(page, true);
  await button(dialog(page), '这个我不会').click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  expect((await shown(page)) === first, '没存上时不能换题');
  await failWrites(page, false);
  await button(dialog(page), '再试一次').click();
  await turn(page, 2);
  await reply(page);
  await turn(page, 3);
  await button(dialog(page), '关闭').click();
  await dialog(page).waitFor({ state: 'detached' });
  await page.reload();
  await toMap(page);
  await button(home(page), '接着做').click();
  await turn(page, 3);
  let right = 0;
  let count = 2;
  for (; count < 12 && (await dialog(page).locator('.question').count()); count++) {
    expect((await dialog(page).getByText(/答对了|正确答案|✓|✗/).count()) === 0, '摸底时不应该说对错');
    if (await reply(page)) right++;
    await Promise.race([turn(page, count + 2), dialog(page).getByRole('heading', { name: '摸底做完啦！' }).waitFor()]);
  }
  await dialog(page).getByRole('heading', { name: '摸底做完啦！' }).waitFor();
  await dialog(page).getByText(`小宝答了 ${count} 道题`).waitFor();
  expect(right > 0, '至少应该考到一道会的，不然没检查到什么');
  await button(dialog(page), '回星图看看').click();
  await page.context().setOffline(false);
  expect((await home(page).getByText('摸底').count()) === 0, '做完了，首页不应该还有摸底');
  expect(Object.values(await stars(page)).every((state) => state === 'unlearned'), '家长看过之前，星星不应该变');
}

/** 看结果：哪些没学牢、说不算、更新星星 */
async function result(page, expect, look) {
  await enterParent(page);
  await panel(page).getByText('小宝的摸底做完了').waitFor();
  await button(panel(page), '看结果，更新星星').click();
  await sheet(page).waitFor();
  await dialog(page).getByRole('heading', { name: '先从这里补起' }).waitFor();
  await look(page);
  const known = Number(/会的 (\d+) 个/.exec(await dialog(page).locator('.sums').innerText())[1]);
  const assign = dialog(page).getByRole('button', { name: /^布置做题：/ }).first();
  await assign.click();
  await dialog(page).getByRole('button', { name: /^已布置做题：/ }).first().waitFor();
  await dialog(page).getByText(`更新后：${known} 颗点亮`).waitFor();
  await failWrites(page, true);
  await button(dialog(page), '更新星星').click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  expect(Object.values(await stars(page)).every((state) => state !== 'lit'), '没存上，星星不能变');
  await failWrites(page, false);
  await button(dialog(page), '更新星星').click();
  await dialog(page).getByText('星星已经按这次的结果更新了').waitFor();
  const after = Object.values(await stars(page));
  expect(after.filter((state) => state === 'lit').length === known, `应该亮 ${known} 颗，亮了 ${after.filter((state) => state === 'lit').length} 颗`);
  await look(page);
  expect((await dialog(page).getByLabel('只是粗心，这个不算').count()) === 0, '更新以后不能再说不算');
}

/** 再摸一次：能撤回，要点两次 */
async function again(page, expect) {
  await button(dialog(page), '再摸一次底').click();
  await button(dialog(page), '布置给小宝').click();
  await dialog(page).getByText('布置好了').waitFor();
  await button(dialog(page), '知道了').click();
  await panel(page).getByRole('heading', { name: '今天布置的任务（2）' }).waitFor();
  await tab(page, '孩子').click();
  await button(panel(page), '摸底：数学').click();
  await button(dialog(page), '撤回').click();
  await button(dialog(page), '再点一次，撤回').click();
  await dialog(page).getByText('星星已经按这次的结果更新了').waitFor();
  await button(dialog(page), '关闭').click();
  await asKid(page, '小宝');
  await home(page).waitFor();
  expect((await home(page).getByText('摸底').count()) === 0, '撤回了，首页不应该还有');
}

/** 五年级：答错两道算没学牢，家长说粗心就不改；中途由家长结束 */
async function careless(page, expect) {
  await enterParent(page);
  await tab(page, '孩子').click();
  await button(panel(page), '添加孩子').click();
  await fillKid(page, '大宝', 5);
  await button(dialog(page), '存好').click();
  await dialog(page).waitFor({ state: 'detached' });
  await tab(page, '孩子').click();
  await button(panel(page), '摸底：数学').click();
  await dialog(page).getByLabel('从哪一册考起').selectOption({ label: '五年级上册' });
  await button(dialog(page), '布置给大宝').click();
  await button(dialog(page), '知道了').click();
  await asKid(page, '大宝');
  await button(home(page), '开始').click();
  const blank = dialog(page).getByRole('group', { name: '把答案填在空格里' });
  for (let n = 1; n <= 2; n++) {
    await turn(page, n);
    if (await blank.count()) {
      for (let boxes = await blank.getByRole('button').count(); boxes > 0; boxes--) {
        for (const digit of '9871') await page.keyboard.press(digit);
        await page.keyboard.press('Enter');
      }
    } else {
      const options = dialog(page).getByRole('group', { name: '选项' }).getByRole('button');
      expect(await next(page).isDisabled(), '没选之前不能下一题');
      await options.first().click();
      await options.nth(1).click();
      expect((await options.nth(1).getAttribute('aria-pressed')) === 'true' && (await options.first().getAttribute('aria-pressed')) === 'false', '按下一题之前能改');
      await next(page).click();
    }
  }
  await turn(page, 3);
  await button(dialog(page), '关闭').click();
  await enterParent(page);
  await button(panel(page), '查看').click();
  await dialog(page).getByText('已经做了 2 道，还没做完').waitFor();
  await button(dialog(page), '不往下做了，看结果').click();
  await dialog(page).getByText('答了 2 道题').waitFor();
  const doubt = dialog(page).getByLabel('只是粗心，这个不算');
  // 选项题碰巧选对时没有“没学牢”的，不算这一项
  if (await doubt.count()) {
    // 本来就待点亮的不用变；没学过的考砸了，变成待点亮
    await dialog(page).getByText(/更新后：\d+ 颗变成待点亮|星图和这次的结果一样/).waitFor();
    for (const one of await doubt.all()) await one.check();
    await dialog(page).getByText('星图和这次的结果一样，不用改').waitFor();
  }
  await button(dialog(page), '先不更新，再考最多 20 道').click();
  await dialog(page).getByText('已经做了 2 道，还没做完').waitFor();
}

await report('摸底检查', async (add) => {
  const app = await appServer('placement');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
    await prepare(page, add);
    const look = async () => {
      for (const [width, height] of [[1180, 820], [820, 1180], [390, 800]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        for (const problem of await page.evaluate(inspect)) add(`${width} 宽：${problem}`);
      }
      await page.setViewportSize({ width: 1180, height: 820 });
    };
    await page.goto(app.base);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await begin(page, expect);
    await take(page, expect);
    await result(page, expect, look);
    await again(page, expect);
    await careless(page, expect);
  } finally {
    await browser?.close();
    await app.remove();
  }
});
