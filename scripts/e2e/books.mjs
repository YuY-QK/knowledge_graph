// 学完一册：最后一颗点亮后告诉孩子学完了，带到下一册；变暗的提醒复习
import { chromium, inspect, report } from './lib.mjs';
import { readFileSync } from 'node:fs';
import { appServer, backToMap, button, dialog, finishQuiz, panel, toMap, prepare, startQuiz } from './app-lib.mjs';

const DAY = 86_400_000;
const BOOK = JSON.parse(readFileSync(new URL('../../packages/content/nodes.json', import.meta.url), 'utf8')).filter(({ book }) => book.grade === 1 && book.term === 1);
const LAST = BOOK.find(({ id }) => id === 'add5432');
const TOTAL = BOOK.length;

/** 在页面里直接写本机库：一年级孩子，一年级上册只差最后一颗 */
async function seed({ DAY, nodes }) {
  const at = Date.now() - DAY;
  const day = new Date(at).toISOString().slice(0, 10);
  const add = (type, id, kid, fields) => ({ type, id, kid, fields, stamps: {}, deleted: false });
  const records = nodes.map((node) =>
    add('event', `e-${node}`, 'k1', { node, at, day, effect: 'set', learned: true, level: 5 }),
  );
  records.push(add('kid', 'k1', null, { name: '小宝', grade: 1, order: 0 }));
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('kg', 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const tx = db.transaction(['records', 'meta'], 'readwrite');
  for (const record of records) tx.objectStore('records').put(record);
  tx.objectStore('meta').put({ autoRead: false, lastKid: 'k1' }, 'settings');
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

const heading = (page) => panel(page).locator('h2').first().innerText();
const has = async (scope, text) => (await scope.getByText(text).count()) > 0;

await report('学完一册检查', async (add) => {
  const app = await appServer('books');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
    await prepare(page, add);
    await page.clock.install();
    await page.goto(app.base);
    await button(page, '添加孩子').waitFor();
    await page.evaluate(seed, { DAY, nodes: BOOK.filter((node) => node !== LAST).map(({ id }) => id) });
    await page.reload();
    await toMap(page);
    await page.locator('.panel h2').waitFor();

    expect(await has(panel(page), `学会了 ${TOTAL - 1} 颗，还差 1 颗`), '首页应该写还差几颗');
    const next = panel(page).getByRole('region', { name: '下一颗星' });
    expect((await next.innerText()).includes(LAST.title), `下一颗不对：${await next.innerText()}`);
    await button(next, '去看看').click();
    await startQuiz(page);
    await finishQuiz(page);
    await dialog(page).getByText(`一年级上册学完了，${TOTAL} 颗星全点亮过！`).waitFor();
    expect((await dialog(page).getByRole('button', { name: /^下一颗/ }).count()) === 0, '学完了不应该还有下一颗');
    await backToMap(page).click();
    await button(panel(page), '返回').click();
    expect(await has(panel(page), '一年级上册学完了！'), '首页应该写学完了');
    await button(panel(page), '去看一年级下册').click();
    // 星图对准这一册的下一颗；列表里标着正在看哪一册
    const seen = await page.evaluate(() => {
      const area = document.querySelector('.star-map .stars').getBoundingClientRect();
      const box = document.querySelector('.nd:has(.beckon) .core').getBoundingClientRect();
      return box.left > area.left && box.right < area.right && box.top > area.top && box.bottom < area.bottom;
    });
    expect(seen, '星图应该对准一年级下册的下一颗');
    const views = page.getByRole('group', { name: '怎么看' });
    await button(views, '列表').click();
    expect((await page.locator('.books [aria-pressed="true"]').innerText()).startsWith('一年级下册'), '应该换到一年级下册');
    await button(views, '星图').click();
    expect(await has(panel(page), '学会了 0 颗，还差 27 颗'), '首页应该写一年级下册学了多少');
    for (const problem of await page.evaluate(inspect)) add(problem);

    // 过些天再打开，先提醒复习
    await page.clock.fastForward(10 * DAY);
    await page.reload();
    await toMap(page);
    await page.locator('.panel h2').waitFor();
    const faded = panel(page).getByRole('region', { name: '变暗了，来复习一下' });
    expect((await faded.count()) === 1, '有变暗的应该提醒复习');
    await button(faded, '让它重新亮起来').click();
    await finishQuiz(page);
    await dialog(page).getByRole('heading', { name: /亮起来了/ }).waitFor();
    expect((await heading(page)).startsWith('小宝，'), '做完应该还在首页');
  } finally {
    await browser?.close();
    await app.remove();
  }
});
