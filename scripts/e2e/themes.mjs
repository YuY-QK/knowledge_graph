// 按知识的关系摆的星图：选主题飞过去、名字不叠、点开一颗亮出有关系的、画面外的有指路牌、家长连的线；三个学科、几种尺寸
import { chromium, inspect, report } from './lib.mjs';
import { appServer, asKid, enterParent, firstRun, landed, openCard, panel, prepare, step, toMap, user } from './app-lib.mjs';

const sizes = [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 1920, height: 1080 },
  { width: 390, height: 800 },
];

const bar = (page) => page.getByRole('group', { name: '看哪个主题' });
const theme = (page, name) => bar(page).getByRole('button', { name: new RegExp(`^${name}，`) });
const current = async (page) => (await bar(page).locator('[aria-pressed="true"]').allInnerTexts()).join().split(/\s/)[0];
const heading = (page) => panel(page).locator('h2').first().innerText();
const signs = (page) => page.locator('.edge-signs button:not([hidden])');

/** 画面里叠在一起的名字 */
const crowded = (page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.nd, .theme-name')].map((one) => {
      const texts = [...one.querySelectorAll('.name, .theme-name text')].map((text) => text.getBoundingClientRect()).filter(({ width }) => width);
      if (!texts.length) return null;
      return {
        name: one.textContent,
        left: Math.min(...texts.map((box) => box.left)), right: Math.max(...texts.map((box) => box.right)),
        top: Math.min(...texts.map((box) => box.top)), bottom: Math.max(...texts.map((box) => box.bottom)),
      };
    }).filter(Boolean);
    return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2).map((b) => `${a.name} 和 ${b.name}`));
  });
/** 一颗星是不是整颗都在画面里 */
const seen = (page, id) =>
  page.evaluate((id) => {
    const area = document.querySelector('.star-map .stars').getBoundingClientRect();
    const box = document.querySelector(`[data-node="${id}"] .core`).getBoundingClientRect();
    return box.left >= area.left && box.right <= area.right && box.top >= area.top && box.bottom <= area.bottom;
  }, id);
/** 从正在看的这颗亮出来的线 */
const focused = (page) => page.locator('.focus-lines path').evaluateAll((all) => all.map((path) => path.getAttribute('class')));
const related = (page, kind) => page.locator(`.nd.related.tone-${kind}`).evaluateAll((all) => all.map((one) => one.dataset.node).sort());

async function flows(page, expect, look, viewport) {
  const short = viewport.width < 600;
  await landed(page);
  expect((await page.locator('.star-map').innerText()).match(/年级|单元/) === null, '星图上不应该写年级和单元');
  expect((await current(page)) !== '', '打开时应该标出在看哪个主题');

  // 选主题：飞过去，上面标出来
  await theme(page, '分数').click();
  await landed(page);
  expect((await current(page)) === '分数', `应该标出“分数”：${await current(page)}`);
  expect(short || ((await seen(page, 'frac3')) && (await seen(page, 'fdiff'))), '三年级和五年级讲的分数应该在一起，同时看得见');
  expect((await crowded(page)).length === 0, `名字叠在一起：${await crowded(page)}`);
  await look('一个主题');

  // 点开一颗：要先会的、学会它就能学的、没有先后但有关系的
  await openCard(page, 'p177');
  await landed(page);
  expect((await current(page)) === '分数', '点开分数里的一颗，上面应该还是分数');
  const kinds = await focused(page);
  expect(kinds.includes('tone-before') && kinds.includes('tone-after') && kinds.includes('tone-linked'), `点开后应该亮出几种关系的线：${kinds}`);
  expect((await related(page, 'before')).length > 0, '要先会的没有亮');
  const label = await page.locator('.nd.related.tone-before').first().getAttribute('aria-label');
  expect(label.endsWith('，要先会'), `读屏名字里应该有关系：${label}`);
  expect((await page.locator('.map-legend').isVisible()) === !short, '图例应该看得见；手机上地方小，不显示');
  const dim = await page.locator('.nd:not(.related):not(.selected):not(.has-task)').first().evaluate(async (one) => {
    await Promise.all(one.getAnimations().map((all) => all.finished.catch(() => undefined)));
    return Number(getComputedStyle(one).opacity);
  });
  expect(dim < 0.6, `没有关系的应该暗下去：${dim}`);
  await step(page, '补').click();
  expect((await panel(page).getByText('也有关系').count()) === 1, '卡片的“补”里应该列出也有关系的');

  // 三年级和五年级都学分数比大小：两头都写着
  await openCard(page, 'p227');
  await landed(page);
  expect((await focused(page)).includes('tone-again'), '再学一次的应该亮着自己的颜色');
  await step(page, '补').click();
  expect((await panel(page).getByRole('heading', { name: '以后还会再学一次' }).count()) === 1, '应该写着以后还会再学一次');
  await look('再学一次');
  await panel(page).getByRole('button', { name: /^分数的大小比较/ }).click();
  await step(page, '补').click();
  expect((await panel(page).getByRole('heading', { name: '以前学过一次，这次学得更深' }).count()) === 1, '应该写着以前学过一次');
  await openCard(page, 'p177');
  await landed(page);

  // 有关系的在画面外：边上有指路牌，点了就过去
  if (short) expect((await signs(page).count()) === 0, '手机上开着面板时不应该有指路牌');
  else {
    // 往一边拖，让有关系的跑到画面外
    const box = await page.locator('.star-map .stars').boundingBox();
    await page.mouse.move(box.x + 30, box.y + box.height - 40);
    await page.mouse.down();
    await page.mouse.move(box.x + 330, box.y + box.height - 330, { steps: 5 });
    await page.mouse.up();
    const count = await signs(page).count();
    expect(count > 0, '有关系的在画面外时，边上应该有指路牌');
    const boxes = await signs(page).evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ left, right, top, bottom }) => ({ left, right, top, bottom })));
    expect(boxes.every((a, i) => boxes.slice(i + 1).every((b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 1 || b.bottom <= a.top + 1)), '指路牌叠在一起');
    await look('有指路牌时');
    if (count) {
      const name = (await signs(page).first().getAttribute('aria-label')).split('：')[1];
      await signs(page).first().click();
      await landed(page);
      expect((await heading(page)) === name, `点指路牌应该打开 ${name}：${await heading(page)}`);
      expect(await seen(page, await page.locator('.nd.selected').getAttribute('data-node')), '点指路牌后应该看得见那颗');
    }
  }

  // 开着卡片换主题：卡片合上，飞到那一团
  await theme(page, '长度').click();
  await landed(page);
  expect((await current(page)) === '长度' && (await page.locator('.nd.selected').count()) === 0, `换主题后应该合上卡片，标出“长度”：${await current(page)}`);
  expect((await focused(page)).length === 0, '合上卡片后线应该收起来');

  // 自己拖着走，上面跟着换
  await page.waitForTimeout(250);
  const box = await page.locator('.star-map .stars').boundingBox();
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + Math.min(box.width - 20, 620), box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
  }
  await page.waitForTimeout(400);
  expect((await current(page)) !== '长度' && (await current(page)) !== '', `拖到别处，上面应该跟着换：${await current(page)}`);
}

await report('按关系摆的星图检查', async (add) => {
  const app = await appServer('themes');
  let browser;
  try {
    browser = await chromium.launch();
    await Promise.all(sizes.map(async (viewport) => {
      const at = `${viewport.width}：`;
      const expect = (ok, what) => ok || add(at + what);
      const page = await (await browser.newContext({ viewport })).newPage();
      await prepare(page, (problem) => add(at + problem));
      const look = async (where) => {
        for (const problem of await page.evaluate(inspect)) add(`${at}${where}：${problem}`);
      };
      await page.goto(app.base);
      await firstRun(page, { name: '小宝', grade: 5, ticks: [] });
      await flows(page, expect, look, viewport);

      // 科学、英语也是按主题
      for (const [name, one] of [['科学', '光和影子'], ['英语', '食物和植物']]) {
        await subject(page, name);
        await theme(page, one).click();
        await landed(page);
        expect((await current(page)) === one, `${name}没有飞到“${one}”`);
        expect((await crowded(page)).length === 0, `${name}的名字叠在一起：${await crowded(page)}`);
      }
      await subject(page, '数学');
      if (viewport !== sizes[0]) return page.context().close();

      // 家长连的线：虚线画出来，点开时也算有关系
      await enterParent(page);
      await openCard(page, 'p177');
      await step(page, '补').click();
      await panel(page).getByRole('button', { name: '连线', exact: true }).click();
      const dialog = page.locator('dialog[open]');
      await dialog.getByLabel('和哪个知识点连').selectOption({ label: '认识人民币' });
      await dialog.getByRole('button', { name: '连上', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      expect((await page.locator('.links-on-map path').count()) === 1, '家长连的线没有画出来');
      expect(await page.locator('[data-node="money"]').evaluate((one) => one.matches('.related')), '家长连的应该算有关系');
      await asKid(page, '小宝');

      // 以前停在“联想”的，打开是星图
      await page.evaluate(async () => {
        const db = await new Promise((done) => (indexedDB.open('kg', 1).onsuccess = (event) => done(event.target.result)));
        const store = db.transaction('meta', 'readwrite').objectStore('meta');
        const settings = await new Promise((done) => (store.get('settings').onsuccess = (event) => done(event.target.result)));
        await new Promise((done) => (store.put({ ...settings, mapView: 'related' }, 'settings').onsuccess = done));
        db.close();
      });
      await page.reload();
      await toMap(page);
      expect((await page.locator('.star-map .stars').count()) === 1, '以前停在“联想”的，打开应该是星图');
      await user(page, '小宝').waitFor();
      await page.context().close();
    }));
  } finally {
    await browser?.close();
    await app.remove();
  }
});

/** 换学科，再去看星图 */
async function subject(page, name) {
  await page.locator('.subject-toggle').click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${name}`) }).click();
  const see = page.getByRole('button', { name: '看星图', exact: true });
  await page.locator('.star-map, .route-page').first().waitFor();
  if (await see.count()) await see.click();
  await landed(page);
}
