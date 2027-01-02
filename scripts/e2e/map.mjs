// 对构建后的本机版测星图、孩子首页和知识卡片：往本机库里放两个孩子，在几种尺寸下操作
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { landed } from './app-lib.mjs';
import { chromium, freePort, inspect, report, startServer } from './lib.mjs';

const sizes = [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 507, height: 820 },
  { width: 390, height: 800 },
];
const DAY = 86_400_000;
const NODES = JSON.parse(readFileSync(new URL('../../packages/content/nodes.json', import.meta.url), 'utf8'));
const inBook = (grade, term) => NODES.filter(({ book }) => book.grade === grade && book.term === term).map(({ id }) => id);
/** 大宝学会了的：五年级上册全部，低年级的几颗，和它们的前置 */
const LEARNED = new Set();
const learn = (id) => {
  if (LEARNED.has(id)) return;
  LEARNED.add(id);
  NODES.find((node) => node.id === id).requires.forEach(learn);
};
[...inBook(5, 1), 'add10', 'mult', 'share', 'frac3', 'fadd3', 'factor', 'fbasic', 'fmean'].forEach(learn);
const FIRST = inBook(1, 1);
const LEFT = FIRST.filter((id) => !LEARNED.has(id));

/** 在页面里直接写本机库：一个五年级和一个一年级孩子 */
async function seed({ DAY, known }) {
  const now = Date.now();
  const day = (at) => new Date(at).toISOString().slice(0, 10);
  const records = [];
  const add = (type, id, kid, fields) => records.push({ type, id, kid, fields, stamps: {}, deleted: false });
  add('kid', 'k5', null, { name: '大宝', grade: 5, order: 0 });
  add('kid', 'k1', null, { name: '小宝', grade: 1, order: 1 });
  // level 0 是待点亮
  const learned = (kid, node, level, daysAgo = 0) => {
    const at = now - daysAgo * DAY;
    add('event', `${kid}-${node}`, kid, { node, at, day: day(at), effect: 'set', learned: true, level });
  };
  for (const node of known) learned('k5', node, 5);
  // 自己做题点亮的，隔久了就该复习
  const passed = (node, daysAgo) => add('event', `k5-${node}`, 'k5', { node, at: now - daysAgo * DAY, day: day(now - daysAgo * DAY), effect: 'pass' });
  passed('lcm', 30);
  passed('common', 10);
  learned('k5', 'gcd', 0);
  learned('k5', 'fdiff', 0);
  learned('k1', 'count10', 3);
  learned('k1', 'split10', 0);
  const task = (id, kid, node, doneAt = null) => add('task', id, kid, { node, kind: 'quiz', at: now - 1000, doneAt });
  task('t1', 'k5', 'fdiff');
  task('t2', 'k5', 'factor', now);
  task('t3', 'k1', 'split10');
  for (const id of ['m1', 'm2']) {
    add('mistake', id, 'k5', { node: 'fdiff', source: 'quiz', text: '1/2 + 1/3 =（　）　选了 2/5，正确答案是 5/6', root: 'common', at: now, fixedAt: null });
  }
  add('task', 'broken', 'k5', { node: 'fdiff' });

  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('kg', 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const tx = db.transaction(['records', 'meta'], 'readwrite');
  for (const record of records) tx.objectStore('records').put(record);
  tx.objectStore('meta').put({ autoRead: true, lastKid: 'k5' }, 'settings');
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** 飞到地方了再量 */
const scale = async (page) => {
  await landed(page);
  return page.locator('[data-map-view]').evaluate((g) => Number(/scale\(([\d.]+)\)/.exec(g.getAttribute('transform'))[1]));
};
const transform = (page) => page.locator('[data-map-view]').getAttribute('transform');

/** 星星的圆心不在画面里的那些 */
const outside = async (page) => {
  await landed(page);
  return page.evaluate(() => {
    const map = document.querySelector('.star-map .stars').getBoundingClientRect();
    return [...document.querySelectorAll('.nd')]
      .filter((node) => {
        const box = node.querySelector('.core').getBoundingClientRect();
        return box.left < map.left - 1 || box.right > map.right + 1 || box.top < map.top - 1 || box.bottom > map.bottom + 1;
      })
      .map((node) => node.dataset.node);
  });
};

const star = (page, id) => page.locator(`[data-node="${id}"]`);
/** 远景里点一下先放大，看得清了再点星星 */
async function clickStar(page, id) {
  await page.getByRole('button', { name: '全图' }).click();
  await landed(page);
  if (await page.locator('.star-map[data-far]').count()) await star(page, id).locator('.core').click({ force: true });
  await landed(page);
  await star(page, id).locator('.core').click();
}
/** 标题、正文的字号，和标签按钮的高度 */
const typeSizes = (page) =>
  page.evaluate(() => {
    const font = (selector) => getComputedStyle(document.querySelector(selector)).fontSize;
    return [font('.panel h2'), font('.panel .tabs button'), font('.who button'), document.querySelector('.panel .tabs button').offsetHeight].join(' ');
  });
const heading = (page) => page.locator('.panel h2').innerText();

async function flows(page, expect, size) {
  const narrow = size.width < 900;
  const who = page.getByRole('navigation', { name: '使用者' });
  const panel = page.getByRole('region', { name: '内容' });

  // 首页
  expect((await heading(page)) === '大宝，还有 1 个任务', `首页标题不对：${await heading(page)}`);
  expect((await panel.getByText('✓ 完成了').count()) === 1, '今天做完的任务应该显示“完成了”');
  expect((await panel.getByRole('button', { name: '听一听' }).count()) === 0, '五年级不应该有“听一听”');
  expect((await page.getByText('有 1 条记录读不出来').count()) === 1, '读不出来的记录要提示');
  for (const state of ['lit', 'ready', 'dim', 'unlearned']) {
    expect((await page.locator(`.nd.${state}`).count()) > 0, `星图上没有 ${state} 状态的星星`);
  }
  expect((await star(page, 'fdiff').locator('.task-ring').count()) === 1, '有任务的星星应该有光环');
  expect((await star(page, 'fdiff').locator('.badge').textContent()) === '2', '错题数应该是 2');
  expect((await star(page, 'fdiff').getAttribute('aria-label')) === '异分母分数加减法，待点亮，有任务，2 道错题没订正', '星星的读屏名字不对');
  expect((await scale(page)) >= 0.8 || (await outside(page)).length > 0, '打开时看不清就不应该显示全图');
  expect((await outside(page)).includes('fdiff') === false, '打开时应该能看到第一个没完成的任务');

  // 全图和缩放
  await page.getByRole('button', { name: '全图' }).click();
  const hidden = await outside(page);
  expect(hidden.length === 0, `全图后还有看不见的星星：${hidden.join('、')}`);
  const fitted = await scale(page);
  // 知识点多了，全图看不清名字：只画星星和主题名，点一下放大
  expect(fitted < 0.5, `五年级的全图应该是远景：${fitted}`);
  expect(!(await star(page, 'fdiff').locator('.name').isVisible()), '远景里不应该写看不清的名字');
  const labels = await page.locator('.theme-name:not([data-crowded]) text:first-child').evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ left, right, top, bottom }) => ({ left, right, top, bottom })));
  expect(labels.length > 5 && labels.every(({ top, bottom }) => bottom - top >= 14), `远景里的主题名太少或太小：${labels.length} 个`);
  const onTop = labels.some((a, i) => labels.slice(i + 1).some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom - 4 && b.top < a.bottom - 4));
  expect(!onTop, '远景里的主题名叠在一起');
  const before = await heading(page);
  await landed(page);
  await star(page, 'fdiff').locator('.core').click({ force: true });
  expect((await scale(page)) >= 0.93, '远景里点一下应该放大到看得清');
  expect((await heading(page)) === before, '远景里点一下不应该打开卡片');
  expect(!(await outside(page)).includes('fdiff'), '放大后应该看得到点的那颗');
  await page.getByRole('button', { name: '全图' }).click();
  await landed(page);
  await page.getByRole('button', { name: '放大', exact: true }).click();
  expect((await scale(page)) > fitted, '放大按钮没有放大');
  await page.getByRole('button', { name: '缩小', exact: true }).click();
  expect(Math.abs((await scale(page)) - fitted) < 0.01, '缩小按钮没有缩回来');
  for (let i = 0; i < 24; i++) await page.getByRole('button', { name: '放大', exact: true }).click();
  expect((await scale(page)) === 2.5, '最多放大到 2.5 倍');
  for (let i = 0; i < 24; i++) await page.getByRole('button', { name: '缩小', exact: true }).click();
  expect((await scale(page)) === Math.min(0.3, fitted), `最少缩到 0.3 倍或全图：${await scale(page)}`);
  await page.getByRole('button', { name: '全图' }).click();

  // 点星星打开卡片，点前置跳转
  await clickStar(page, 'fdiff');
  expect((await heading(page)) === '异分母分数加减法', `点星星没有打开卡片：${await heading(page)}`);
  const step = (name) => panel.getByRole('tab', { name: new RegExp(`^${name}`) });
  await step('补').click();
  expect((await panel.getByText('这里有 2 道错题').count()) === 1, '卡片上应该列出错题');
  await step('练').click();
  const start = panel.getByRole('button', { name: '做题，点亮它' });
  const [button, area] = [await start.boundingBox(), await panel.boundingBox()];
  expect(button.y >= area.y && button.y + button.height <= Math.min(size.height, area.y + area.height) + 0.5, '做题按钮应该不用滚动就看得见');
  for (const problem of await page.evaluate(inspect)) expect(false, `知识卡片${problem}`);
  await step('补').click();
  await panel.getByRole('button', { name: '通分，该复习' }).click();
  expect((await heading(page)) === '通分', '点前置没有跳过去');
  expect((await star(page, 'common').getAttribute('aria-current')) === 'true', '星图上没有选中跳到的星星');
  expect((await step('练').getAttribute('aria-selected')) === 'true', '该复习的应该直接到“练”');
  await step('学').click();
  expect((await panel.locator('.example .fr').count()) > 0, '例题里的分数应该竖着写');

  // 找根源
  await clickStar(page, 'fdiff');
  await step('补').click();
  await panel.getByRole('button', { name: '老是错？找找根源' }).click();
  const roots = panel.getByRole('list', { name: '可能的根源' }).getByRole('listitem');
  const first = await roots.first().innerText();
  expect(first.includes('通分') && first.includes('做错的题像是这里没弄懂'), `第一个根源应该是通分：${first}`);
  expect(first.includes('通分 → 异分母分数加减法'), `根源路径不对：${first}`);
  expect((await page.locator('[data-branch="common>fdiff"].on-path').count()) === 1, '根源路径没有高亮');
  expect((await star(page, 'common').getAttribute('class')).includes('on-path'), '根源星星没有高亮');
  await roots.first().getByRole('button').click();
  expect((await heading(page)) === '通分', '点根源没有跳到那颗星');
  await clickStar(page, 'count10');
  await step('补').click();
  await panel.getByRole('button', { name: '老是错？找找根源' }).click();
  expect((await panel.getByText('前面的知识都亮着，问题可能就在这个知识点本身').count()) === 1, '没有根源时的说明不对');
  await clickStar(page, 'fmix');
  await step('练').click();
  expect((await panel.getByRole('button', { name: '我学会了，来点亮' }).count()) === 1, '没学的也能自己点亮');
  await panel.getByRole('button', { name: '返回' }).click();
  expect((await heading(page)).startsWith('大宝'), '返回后应该回到首页');

  // 换一册看，不用改年级：在列表里选
  const views = page.getByRole('group', { name: '怎么看' });
  await views.getByRole('button', { name: '列表' }).click();
  const books = page.getByRole('group', { name: '看哪一册' });
  const book = (name) => books.getByRole('button', { name: new RegExp(`^${name}，`) });
  expect((await book('五年级下册').getAttribute('aria-pressed')) === 'true', '打开时应该在看五年级下册');
  await book('一年级上册').click();
  expect((await book('一年级上册').getAttribute('aria-pressed')) === 'true', '没有换到一年级上册');
  expect((await panel.getByText(`学会了 ${FIRST.length - LEFT.length} 颗，还差 ${LEFT.length} 颗`).count()) === 1, '首页应该写这一册学了多少');
  await views.getByRole('button', { name: '星图' }).click();
  expect(!(await outside(page)).includes(LEFT[0]), '换回星图应该对准这一册里下一颗要点亮的');
  await who.getByRole('button', { name: '大宝' }).click();
  await page.getByRole('button', { name: '看星图', exact: true }).click();
  await page.getByRole('button', { name: '全图' }).click();
  await landed(page);

  // 键盘打开
  await star(page, 'lcm').focus();
  await page.keyboard.press('Enter');
  expect((await heading(page)) === '最小公倍数', '键盘回车没有打开卡片');

  // 全图里打开的，会放大到看得清
  await page.waitForFunction(() => !document.querySelector('.star-map[data-far]')).catch(() => expect(false, '从全图打开卡片后没有放大'));

  // 拖动不误开；滚轮缩放
  await landed(page);
  const map = await page.locator('.star-map .stars').boundingBox();
  const target = await page.evaluate(() => {
    const map = document.querySelector('.star-map .stars');
    for (const node of map.querySelectorAll('.nd:not([aria-current])')) {
      const box = node.querySelector('.core').getBoundingClientRect();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      // 离边远一些，拖出星图就收不到了
      const edge = map.getBoundingClientRect();
      if (x < edge.left + 70 || x > edge.right - 70 || y < edge.top + 70 || y > edge.bottom - 70) continue;
      if (document.elementFromPoint(x, y)?.closest('[data-node]') === node) return { x, y };
    }
  });
  if (!target) expect(false, '放大后画面里找不到别的星星');
  else {
    const before = await transform(page);
    await page.mouse.move(target.x, target.y);
    await page.mouse.down();
    // 来回各拖一次：某一边已经到头时另一边还能动
    await page.mouse.move(target.x + 60, target.y + 60, { steps: 6 });
    const there = await transform(page);
    await page.mouse.move(target.x - 60, target.y - 60, { steps: 6 });
    const back = await transform(page);
    await page.mouse.up();
    expect(there !== before || back !== before, '拖动后星图没有移动');
    expect((await heading(page)) === '最小公倍数', `拖动后误开了卡片：${await heading(page)}`);
    // 手指轻微晃动仍然算点
    await page.getByRole('button', { name: '全图' }).click();
    await landed(page);
    await star(page, 'gcd').locator('.core').click({ force: true });
    await landed(page);
    const box = await star(page, 'gcd').locator('.core').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 4, box.y + box.height / 2 + 3);
    await page.mouse.up();
    expect((await heading(page)) === '最大公因数', '拖动过后再点星星打不开');
  }
  const still = await scale(page);
  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(100);
  expect((await scale(page)) > still, '滚轮没有缩放');

  // 窄屏只看星图
  const toggle = page.getByRole('button', { name: '只看星图' });
  expect((await toggle.isVisible()) === narrow, '“只看星图”只应该在窄屏出现');
  if (narrow) {
    await toggle.click();
    expect(!(await panel.isVisible()), '只看星图时面板应该收起');
    for (const problem of await page.evaluate(inspect)) expect(false, `只看星图时${problem}`);
    await page.getByRole('button', { name: '全图' }).click();
    expect((await outside(page)).length === 0, '只看星图的全图有看不见的星星');
    await page.getByRole('button', { name: '显示面板' }).click();
    expect(await panel.isVisible(), '面板没有回来');
  }

  // 一年级
  await who.getByRole('button', { name: '小宝' }).click();
  await page.getByRole('button', { name: '看星图', exact: true }).click();
  expect((await heading(page)) === '小宝，还有 1 个任务', '切换孩子后首页不对');
  const small = await typeSizes(page);
  expect((await panel.getByRole('button', { name: '听一听' }).count()) === 1, '一年级应该有“听一听”');
  expect((await who.getByRole('button', { name: '小宝' }).getAttribute('aria-pressed')) === 'true', '顶栏没有标出当前孩子');
  expect((await star(page, 'fdiff').getAttribute('class')).includes('unlearned'), '一年级的星图上也有五年级的知识点，状态是自己的');
  for (const problem of await page.evaluate(inspect)) expect(false, `一年级首页${problem}`);
  await clickStar(page, 'split10');
  expect((await panel.getByRole('button', { name: '听一听' }).count()) === 1, '一年级的卡片应该有“听一听”');
  for (const problem of await page.evaluate(inspect)) expect(false, `一年级卡片${problem}`);
  await who.getByRole('button', { name: '大宝' }).click();
  await page.getByRole('button', { name: '看星图', exact: true }).click();
  // 不按年级换大字
  const big = await typeSizes(page);
  expect(big === small, `两个孩子的字号和按钮不一样大：${big}；${small}`);
  await who.getByRole('button', { name: '小宝' }).click();
  await page.getByRole('button', { name: '看星图', exact: true }).click();

  // 弹层动作带着正确的孩子
  await panel.getByRole('button', { name: '开始' }).click();
  const dialog = page.locator('dialog[open]');
  await dialog.waitFor().catch(() => expect(false, '点“开始”没有打开做题弹层'));
  await page.keyboard.press('Escape');

  // 重新打开还是上次的孩子
  await page.reload();
  await page.getByRole('button', { name: '看星图', exact: true }).click();
  await page.locator('.panel h2').waitFor();
  expect((await heading(page)).startsWith('小宝'), '重新打开应该从上次的孩子开始');

  const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > document.documentElement.clientHeight);
  expect(!scrolls, '整页不应该能上下滚动');
}

/** 手指点一下打开卡片，单指拖动只移动星图 */
async function fingers(page, expect) {
  await page.getByRole('button', { name: '全图' }).click();
  await landed(page);
  await star(page, 'common').locator('.core').tap({ force: true });
  expect((await scale(page)) >= 0.93, '手指点远景没有放大');
  await star(page, 'common').locator('.core').tap();
  expect((await heading(page)) === '通分', '手指点星星没有打开卡片');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '放大', exact: true }).click();
  const session = await page.context().newCDPSession(page);
  const box = await page.locator('.star-map .stars').boundingBox();
  const touch = (type, dy) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width / 2, y: box.y + box.height / 2 + dy }],
    });
  const before = await transform(page);
  await touch('touchStart', 0);
  for (const dy of [30, 60, 90]) await touch('touchMove', dy);
  const moved = await transform(page);
  for (const dy of [30, -30, -90]) await touch('touchMove', dy);
  const back = await transform(page);
  await touch('touchEnd', 0);
  expect(moved !== before || back !== before, '单指拖动没有移动星图');
  expect((await heading(page)) === '通分', '单指拖动误开了卡片');
}

/** 双指张开要放大 */
async function pinch(page, expect) {
  const session = await page.context().newCDPSession(page);
  const box = await page.locator('.star-map .stars').boundingBox();
  const at = (spread) => [
    { x: box.x + box.width / 2 - spread, y: box.y + box.height / 2, id: 1 },
    { x: box.x + box.width / 2 + spread, y: box.y + box.height / 2, id: 2 },
  ];
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '缩小', exact: true }).click();
  const before = await scale(page);
  const opened = await heading(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(30) });
  for (const spread of [45, 60, 75, 90]) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(spread) });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  expect((await scale(page)) > before * 1.5, `双指张开没有放大：${before} → ${await scale(page)}`);
  expect((await heading(page)) === opened, '双指缩放误开了卡片');
}

await report('星图检查', async (add) => {
  const temp = mkdtempSync(join(tmpdir(), 'kg-map-'));
  const port = await freePort();
  const base = `http://localhost:${port}`;
  let server;
  let browser;
  try {
    server = await startServer('npm', ['start', '--silent'], { PORT: String(port), DATA_DIR: join(temp, 'data') }, `${base}/api/health`);
    browser = await chromium.launch();
    const open = async (options, where) => {
      const context = await browser.newContext(options);
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      page.on('console', (message) => message.type() === 'error' && add(`${where}：控制台报错 ${message.text()}`));
      page.on('pageerror', (error) => add(`${where}：页面报错 ${error.message}`));
      await page.goto(base);
      await page.getByRole('link', { name: '设备测试' }).waitFor();
      return page;
    };
    const enter = async (page) => {
      await page.evaluate(seed, { DAY, known: [...LEARNED] });
      await page.reload();
      await page.getByRole('button', { name: '看星图', exact: true }).click();
      await page.locator('.nd').first().waitFor();
    };

    await Promise.all(sizes.map(async (size) => {
      const where = `${size.width}x${size.height}`;
      let count = 0;
      const expect = (ok, what) => {
        if (ok) return;
        count += 1;
        add(`${where}：${what}`);
      };
      const page = await open({ viewport: size }, where);
      for (const problem of await page.evaluate(inspect)) expect(false, `欢迎页${problem}`);
      await enter(page);
      for (const problem of await page.evaluate(inspect)) expect(false, `首页${problem}`);
      try {
        await flows(page, expect, size);
      } catch (error) {
        expect(false, `${error.message}（map.mjs:${/map\.mjs:(\d+)/.exec(error.stack)?.[1]}）`);
      }
      console.log(`星图 ${where}：${count ? `${count} 个问题` : '通过'}`);
      await page.context().close();
    }));

    const touch = await open({ viewport: sizes[1], hasTouch: true }, '触屏');
    await enter(touch);
    const touched = (ok, what) => ok || add(`触屏：${what}`);
    await fingers(touch, touched);
    await pinch(touch, touched);
    const ring = (page) => page.locator('.task-ring').first().evaluate((circle) => getComputedStyle(circle).animationName);
    if ((await ring(touch)) === 'none') add('任务光环应该会闪');
    await touch.emulateMedia({ reducedMotion: 'reduce' });
    const moving = await touch.evaluate(() => document.getAnimations().length);
    if ((await ring(touch)) !== 'none' || moving > 0) add('减弱动态效果时不应该有动画');
    await touch.context().close();
  } finally {
    await browser?.close();
    await server?.stop();
    rmSync(temp, { recursive: true, force: true });
  }
});
