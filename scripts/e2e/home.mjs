// 孩子首页的三页（今天、星星、错题）、星图的分隔线和列表视图：往本机库里放一个二年级孩子，在几种尺寸下操作
import { readFileSync } from 'node:fs';
import { chromium, inspect, report } from './lib.mjs';
import { appServer, button, dialog, panel, toMap, prepare } from './app-lib.mjs';

const sizes = [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
  { width: 390, height: 800 },
];
const DAY = 86_400_000;
const NODES = JSON.parse(readFileSync(new URL('../../packages/content/nodes.json', import.meta.url), 'utf8'));
const inBook = (grade, term) => NODES.filter(({ book }) => book.grade === grade && book.term === term);
const SECOND = inBook(2, 1);
/** 有两道错题的、有一道家长手记的、订正过的 */
const [WRONG, FAR, FIXED] = [SECOND[3], inBook(1, 1)[4], SECOND[1]];
const FADED = SECOND[5];
const DATA = {
  DAY,
  lit: [WRONG, FAR, FIXED, SECOND[0], SECOND[2]].map(({ id }) => id),
  faded: FADED.id,
  ready: SECOND[6].id,
  wrong: WRONG.id,
  far: FAR.id,
  fixed: FIXED.id,
};

async function seed({ DAY, lit, faded, ready, wrong, far, fixed, tasks = [] }) {
  const now = Date.now();
  const day = (at) => new Date(at).toISOString().slice(0, 10);
  const records = [];
  const add = (type, id, fields, kid = 'k2') => records.push({ type, id, kid, fields, stamps: {}, deleted: false });
  const learned = (node, level, ago) => add('event', `e-${node}`, { node, at: now - ago * DAY, day: day(now - ago * DAY), effect: 'set', learned: true, level });
  add('kid', 'k2', { name: '小雨', grade: 2, order: 0 }, null);
  for (const node of lit) learned(node, 5, 0);
  learned(faded, 1, 40);
  learned(ready, 0, 0);
  add('event', 'done', { node: lit[0], at: now, day: day(now), effect: 'pass' });
  const mistake = (id, node, text, source, fixedAt = null) => add('mistake', id, { node, source, text, root: null, at: now - records.length * 1000, fixedAt });
  mistake('m1', wrong, '2 × 7 =（　）　填了 12，正确答案是 14', 'quiz');
  mistake('m2', wrong, '3 × 6 =（　）　选了 16，正确答案是 18', 'quiz');
  mistake('m3', wrong, '最早的一道', 'exam');
  mistake('m4', far, '13 − 5 写成了 9', 'homework');
  mistake('m5', fixed, '订正过的那道', 'quiz', now);
  tasks.forEach((node, i) => add('task', `t${i}`, { node, kind: 'quiz', at: now - 1000 + i, doneAt: null }));
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('kg', 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const tx = db.transaction(['records', 'meta'], 'readwrite');
  for (const record of records) tx.objectStore('records').put(record);
  tx.objectStore('meta').put({ autoRead: false, lastKid: 'k2' }, 'settings');
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

const heading = (page) => panel(page).locator('h2').first().innerText();
const homeTab = (page, name) => panel(page).getByRole('tab', { name: new RegExp(`^${name}`) });
const book = (page, name) => page.getByRole('group', { name: '看哪一册' }).getByRole('button', { name: new RegExp(`^${name}，`) });
const stepOn = (page, name) => panel(page).getByRole('tab', { name: new RegExp(`^${name}`), selected: true });

/** 这颗星选中了，而且整颗都在画面里；卡片打开后稍等一下才移过去 */
async function located(page, id) {
  let problem = '';
  for (let i = 0; i < 20; i++) {
    problem = await whereIs(page, id);
    if (!problem) break;
    await page.waitForTimeout(50);
  }
  return problem;
}
const whereIs = (page, id) =>
  page.evaluate((id) => {
    const node = document.querySelector(`.star-map [data-node="${id}"]`);
    if (node?.getAttribute('aria-current') !== 'true') return '没有选中';
    const box = (node.querySelector('.core') ?? node).getBoundingClientRect();
    const area = document.querySelector('.star-map .stars, .star-map .grid-list').getBoundingClientRect();
    return box.width > 12 && box.left >= area.left - 1 && box.right <= area.right + 1 && box.top >= area.top - 1 && box.bottom <= area.bottom + 1 ? '' : '不在画面里';
  }, id);

/** 画面里的分隔线：最细的有多粗、最淡的有多清楚 */
const bands = (page) =>
  page.evaluate(() => {
    const area = document.querySelector('.star-map .stars').getBoundingClientRect();
    const lines = [...document.querySelectorAll('.band line:not(.none)')].filter((line) => {
      const y = line.getBoundingClientRect().y;
      return y > area.top && y < area.bottom;
    });
    const names = [...document.querySelectorAll('.band-name:not([data-crowded])')].map((name) => name.getBoundingClientRect()).filter((box) => box.bottom > area.top && box.top < area.bottom);
    const alpha = (color) => Number(/rgba\(.*, ([\d.]+)\)/.exec(color)?.[1] ?? 1);
    return {
      lines: lines.length,
      width: Math.min(...lines.map((line) => parseFloat(getComputedStyle(line).strokeWidth) * line.getScreenCTM().a)),
      clear: Math.min(...lines.map((line) => alpha(getComputedStyle(line).stroke) * getComputedStyle(line).strokeOpacity)),
      names: names.length,
    };
  });

async function flows(page, expect) {
  const check = async (where) => {
    for (const problem of await page.evaluate(inspect)) expect(false, `${where}${problem}`);
  };
  const home = panel(page).locator('.kid-home');
  const back = () => button(panel(page), '返回').click();
  let lost;

  // 星图上什么时候都是全部的星星，点哪一册只是移过去
  const all = () => page.locator('.nd').count();
  expect((await all()) === NODES.length, `二年级的星图应该画出全部 ${NODES.length} 颗：${await all()}`);
  const near = await bands(page);
  // 手机上星图只露出一小条，画面里不一定正好有分隔线
  const none = near.lines === 0 && page.viewportSize().width < 600;
  expect((none || (near.width >= 1.2 && near.clear >= 0.5)) && near.names > 0, `打开时分隔线不清楚：${JSON.stringify(near)}`);
  await book(page, '六年级上册').click();
  expect((await all()) === NODES.length, '换一册，星星的多少不应该变');
  await page.getByRole('button', { name: '全图' }).click();
  const far = await bands(page);
  expect(far.lines === 11 && far.width >= 0.7 && far.clear >= 0.35, `全图里应该有 11 条看得见的分隔线：${JSON.stringify(far)}`);
  expect(none || (far.width < near.width * 0.8 && far.clear < near.clear), `分隔线应该越放大越粗、越清楚：全图 ${JSON.stringify(far)}，打开时 ${JSON.stringify(near)}`);
  await book(page, '二年级上册').click();

  // 今天
  await homeTab(page, '今天').click();
  // 变暗的一颗、有错题的两颗，够混着做，就不再单提变暗的那颗
  expect((await home.getByRole('region', { name: '今天的复习' }).innerText()).includes('有 3 颗星该复习了'), '今天页没有提醒复习变暗的和有错题的');
  expect((await home.getByRole('region', { name: '变暗了，来复习一下' }).count()) === 0, '有混合复习时不应该再单提变暗的一颗');
  const week = home.getByRole('region', { name: '最近七天' });
  expect((await week.innerText()).includes('学了 1 天，点亮 1 颗'), `最近七天不对：${await week.innerText()}`);
  await check('今天页');

  // 错题：看得到题目、我的答案、正确答案；没订正的在前面，订正过的收着
  await home.getByRole('button', { name: '错题 4 道，去看看' }).click();
  expect((await homeTab(page, '错题').getAttribute('aria-selected')) === 'true', '点上面的错题没有换到错题页');
  expect((await homeTab(page, '错题').innerText()).includes('4'), '错题页的标签上应该写有几道');
  const card = home.getByRole('region', { name: WRONG.title });
  const text = (await card.innerText()).replace(/\s+/g, ' ');
  expect(text.includes('我的答案 16') && text.includes('正确答案 18'), `错题没有写清楚我的答案和正确答案：${text}`);
  expect(!(await card.getByText('最早的一道').isVisible()), '一个知识点错题多了，应该收起来一些');
  await card.getByText('还有 1 道').click();
  expect(await card.getByText('最早的一道').isVisible(), '展开后应该看得到其余的错题');
  expect(await home.getByText('13 − 5 写成了 9').isVisible(), '家长手记的错题也应该看得到');
  expect(!(await home.getByText('订正过的那道').isVisible()), '订正过的应该先收着');
  await home.getByText('已经补上的 1 道').click();
  expect(await home.getByText('订正过的那道').isVisible(), '订正过的展开后应该看得到');
  await check('错题页');
  await button(card, '再做几道').click();
  await dialog(page).locator('.question').waitFor().catch(() => expect(false, '“再做几道”没有打开做题'));
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({ state: 'detached' });
  await button(card, '先看讲解').click();
  expect((await stepOn(page, '学').count()) === 1, '“先看讲解”应该打开“学”');
  await back();
  expect((await homeTab(page, '错题').getAttribute('aria-selected')) === 'true', '返回后应该还在错题页');
  // 别的册的错题也能定位过去
  await home.getByRole('button', { name: `${FAR.title}，1 道错题，在星图上找到它` }).click();
  expect((await heading(page)) === FAR.title && (await stepOn(page, '补').count()) === 1, '点错题的知识点应该打开它的“补”');
  lost = await located(page, FAR.id);
  expect(!lost, `点错题后星图${lost}`);
  await back();

  // 星星：点一颗，星图移过去；全图里太小，要先放大
  await book(page, '二年级上册').click();
  await homeTab(page, '星星').click();
  const last = SECOND.at(-1);
  expect((await home.locator('.unit-stars button').count()) === SECOND.length, '星星页应该列出这一册的每一颗');
  await check('星星页');
  await page.getByRole('button', { name: '全图' }).click();
  await home.getByRole('button', { name: new RegExp(`^${last.title}，`) }).click();
  expect((await heading(page)) === last.title, '点星星没有打开它的卡片');
  lost = await located(page, last.id);
  expect(!lost, `点星星后星图${lost}`);
  await back();
  expect((await homeTab(page, '星星').getAttribute('aria-selected')) === 'true', '返回后应该还在星星页');

  // 列表
  const views = page.getByRole('group', { name: '怎么看' });
  await button(views, '列表').click();
  const cells = page.locator('.cell');
  expect((await cells.count()) === NODES.length, `列表里应该有全部 ${NODES.length} 个：${await cells.count()}`);
  await check('列表');
  const top = () => page.evaluate(() => {
    const area = document.querySelector('.grid-list').getBoundingClientRect();
    return [...document.querySelectorAll('.grid-list section')].find((one) => one.getBoundingClientRect().bottom > area.top + 60)?.querySelector('h3').textContent;
  });
  expect((await top()).startsWith('二年级上册'), `列表打开时应该停在这一册：${await top()}`);
  await book(page, '六年级上册').click();
  expect((await top()).startsWith('六年级上册'), `点了册名，列表没有移过去：${await top()}`);
  const filter = (name) => page.getByRole('group', { name: '只看哪些' }).getByRole('button', { name: new RegExp(`^${name}`) });
  // 没点亮的平时空心，点中了才填实
  const hollow = page.locator('.cell.unlearned').first();
  const fill = () => hollow.locator('.state-icon path').first().evaluate((path) => getComputedStyle(path).fill);
  expect((await fill()) === 'none', '没点中的应该是空心星');
  await hollow.click();
  expect((await fill()) !== 'none', '点中的应该是实心星');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/列表-${page.viewportSize().width}.png` });
  await back();
  await filter('有错题').click();
  expect((await cells.count()) === 2, `有错题的应该是 2 个：${await cells.count()}`);
  await cells.filter({ hasText: WRONG.title }).click();
  expect((await heading(page)) === WRONG.title, '点列表里的格子没有打开卡片');
  await back();
  await home.getByRole('button', { name: '变暗 1 颗，在列表里看' }).click();
  expect((await cells.count()) === 1 && (await cells.innerText()).includes(FADED.title), '点上面的“变暗”，列表应该只剩变暗的');
  await filter('全部').click();
  await book(page, '二年级上册').click();
  await homeTab(page, '星星').click();
  await home.getByRole('button', { name: new RegExp(`^${last.title}，`) }).click();
  lost = await located(page, last.id);
  expect(!lost, `点星星后列表${lost}`);

  // 记住上次怎么看
  await page.reload();
  await toMap(page);
  await page.locator('.panel h2').waitFor();
  expect((await cells.count()) === NODES.length, '重新打开应该还是列表');
  await button(views, '星图').click();
  expect((await all()) === NODES.length, '没有换回星图');
}

/** 布置了两个任务，打开时对准先布置的那个，不管它在课本里排前还是排后 */
async function firstTask(page, expect) {
  const [first, second] = [inBook(6, 1)[0], inBook(1, 1)[0]];
  await page.evaluate(seed, { ...DATA, tasks: [first.id, second.id] });
  await page.reload();
  await toMap(page);
  await page.locator('.nd').first().waitFor();
  const seen = await page.evaluate((ids) => {
    const area = document.querySelector('.star-map .stars').getBoundingClientRect();
    return ids.map((id) => {
      const box = document.querySelector(`[data-node="${id}"] .core`).getBoundingClientRect();
      return box.top > area.top && box.bottom < area.bottom && box.left > area.left && box.right < area.right;
    });
  }, [first.id, second.id]);
  expect(seen[0] && !seen[1], `打开时应该对准先布置的任务：${seen}`);
}

await report('孩子首页和列表检查', async (add) => {
  const app = await appServer('home');
  let browser;
  try {
    browser = await chromium.launch();
    await Promise.all(
      sizes.map(async (size) => {
        const where = `${size.width}x${size.height}`;
        let count = 0;
        const expect = (ok, what) => {
          if (ok) return;
          count += 1;
          add(`${where}：${what}`);
        };
        const context = await browser.newContext({ viewport: size });
        const page = await context.newPage();
        await prepare(page, (what) => expect(false, what));
        await page.goto(app.base);
        await button(page, '添加孩子').waitFor();
        await page.evaluate(seed, DATA);
        await page.reload();
        await toMap(page);
        await page.locator('.nd').first().waitFor();
        try {
          await flows(page, expect);
          await firstTask(page, expect);
        } catch (error) {
          expect(false, `${error.message}（${/home\.mjs:\d+/.exec(error.stack)?.[0]}）`);
        }
        console.log(`孩子首页和列表 ${where}：${count ? `${count} 个问题` : '通过'}`);
        await context.close();
      }),
    );
  } finally {
    await browser?.close();
    await app.remove();
  }
});
