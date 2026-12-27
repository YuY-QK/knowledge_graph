// 混合复习整条路：家长一键布置，孩子混着做，标错因，用草稿板，连成星座
import { chromium, inspect, report } from './lib.mjs';
import { readFileSync } from 'node:fs';
import {
  answer, appServer, backToMap, button, dialog, enterParent, failWrites, nextButton, panel, toMap, PIN, prepare, recordCount, tab, typePin, asKid, user,
} from './app-lib.mjs';

const DAY = 86_400_000;
const NODES = JSON.parse(readFileSync(new URL('../../packages/content/nodes.json', import.meta.url), 'utf8'));
const LAST = NODES.find(({ id }) => id === 'add5432');
const UNIT = NODES.filter(({ book }) => book.grade === 1 && book.term === 1 && book.unit === LAST.book.unit);
const SAVE_FAILED = '没有存成功，请再试一次';

/** 直接写本机库：一个单元里其他几颗十天前点亮过，最后一颗学过还没点亮 */
async function seed({ at, day, unit, last }) {
  const add = (type, id, kid, fields) => ({ type, id, kid, fields, stamps: {}, deleted: false });
  const records = unit.map((node) => add('event', `e-${node}`, 'k1', { node, at, day, effect: 'set', learned: true, level: node === last ? 0 : 1 }));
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

const board = (page) => dialog(page).getByRole('region', { name: '草稿板' });
const strokes = (page) => board(page).locator('> svg path').count();
async function draw(page) {
  const box = await board(page).locator('> svg').boundingBox();
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 80, { steps: 5 });
  await page.mouse.up();
}
/** 用笔或手指点一下，不松开 */
const touch = (page, type, id, pointerType) =>
  board(page).locator('> svg').evaluate((svg, [type, pointerId, pointerType]) => {
    const { left, top } = svg.getBoundingClientRect();
    svg.setPointerCapture = () => {};
    svg.dispatchEvent(new PointerEvent(type, { pointerId, pointerType, button: 0, clientX: left + 60, clientY: top + 60, bubbles: true }));
  }, [type, id, pointerType]);

await report('混合复习检查', async (add) => {
  const app = await appServer('review');
  const expect = (ok, what) => ok || add(what);
  const look = async (page, where) => (await page.evaluate(inspect)).forEach((problem) => add(`${where}：${problem}`));
  let browser;
  try {
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
    await prepare(page, add);
    await page.goto(app.base);
    await button(page, '添加孩子').waitFor();
    const at = Date.now() - 10 * DAY;
    await page.evaluate(seed, { at, day: new Date(at).toISOString().slice(0, 10), unit: UNIT.map(({ id }) => id), last: LAST.id });
    await page.reload();
    await toMap(page);
    await page.locator('.panel h2').waitFor();

    // 没布置也能复习：只有变暗的，学过没点亮的不在里面
    const card = panel(page).getByRole('region', { name: '今天的复习' });
    expect((await card.innerText()).includes(`有 ${UNIT.length - 1} 颗星该复习了`), `今天的复习写得不对：${await card.innerText()}`);

    // 家长一键布置：先勾好，能改；存不上要说
    await user(page, '家长').click();
    await typePin(page, PIN);
    await dialog(page).getByRole('heading', { name: '再输一次' }).waitFor();
    await typePin(page, PIN);
    await tab(page, '待办').click();
    await button(panel(page), '一键布置今天的复习').click();
    const boxes = dialog(page).getByRole('checkbox');
    await boxes.first().waitFor();
    expect((await boxes.count()) === UNIT.length, `应该列出 ${UNIT.length} 个，实际 ${await boxes.count()}`);
    const ticked = await dialog(page).getByRole('checkbox', { checked: true }).count();
    expect(ticked === Math.min(5, UNIT.length), `应该先勾好 5 个，实际 ${ticked}`);
    await look(page, '一键布置');
    // 只留三个，最后一颗要在里面
    const keep = [LAST, ...UNIT.filter((node) => node !== LAST)].slice(0, 3);
    for (const { title } of UNIT) await dialog(page).getByRole('checkbox', { name: new RegExp(`^${title.replace(/[()（）+]/g, '.')}`) }).setChecked(keep.some((node) => node.title === title));
    await failWrites(page, true);
    const before = await recordCount(page);
    await button(dialog(page), '布置这 3 个').click();
    await dialog(page).getByText(SAVE_FAILED).waitFor();
    await failWrites(page, false);
    expect((await recordCount(page)) === before, '没存成功时不应该留下任务');
    await button(dialog(page), '布置这 3 个').click();
    await dialog(page).waitFor({ state: 'detached' });
    await panel(page).getByRole('heading', { name: '今天布置的任务（3）' }).waitFor();

    // 孩子做：布置的排在最前，题目轮着来，答完才说考的是哪个
    await asKid(page, '小宝');
    await card.getByRole('button', { name: /^混着做/ }).click();
    expect((await dialog(page).getByText(/^考的是/).count()) === 0, '还没答就说了考的是哪个');
    await look(page, '混合复习');

    // 草稿板：能写、能退、能擦；换一题是新的一张
    await button(dialog(page), '打草稿').click();
    await draw(page);
    await draw(page);
    expect((await strokes(page)) === 2, `应该有 2 笔，实际 ${await strokes(page)}`);
    await button(board(page), '退一笔').click();
    expect((await strokes(page)) === 1, '退一笔没有退掉');
    await look(page, '草稿板');
    await button(board(page), '全擦掉').click();
    expect((await strokes(page)) === 0, '全擦掉没有擦干净');
    // 手掌先碰到、笔后到：只留笔的；用过笔以后手指不再画
    await touch(page, 'pointerdown', 11, 'touch');
    await touch(page, 'pointerdown', 12, 'pen');
    await touch(page, 'pointerup', 11, 'touch');
    await touch(page, 'pointerup', 12, 'pen');
    await touch(page, 'pointerdown', 13, 'touch');
    await touch(page, 'pointerup', 13, 'touch');
    expect((await strokes(page)) === 1, `用笔时手掌不应该留下线，实际 ${await strokes(page)} 笔`);

    const seen = [];
    const topic = async () => seen.push(await dialog(page).getByText(/^考的是/).innerText());
    // 第一题两次都做错，标成算错了；其余都做对
    await answer(page, false);
    await topic();
    await button(dialog(page), '看错题').click();
    await look(page, '标错因');
    await button(dialog(page), '再来一道同类的').click();
    expect((await strokes(page)) === 0, '换一题以后草稿应该是空的');
    await answer(page, false);
    await button(dialog(page), '算错了').click();
    await nextButton(page).click();
    for (let i = 1; i < 6; i++) {
      await answer(page);
      await topic();
      await nextButton(page).click();
    }
    expect(new Set(seen.slice(0, 3)).size === 3 && seen.slice(0, 3).join() === seen.slice(3).join(), `题目应该三个知识点轮着来：${seen.join('、')}`);
    const first = UNIT.find(({ title }) => seen[0] === `考的是「${title}」`);
    await dialog(page).getByRole('heading', { name: '2 颗星亮起来了！' }).waitFor();
    await dialog(page).getByText('这 1 颗还要再练').waitFor();
    await look(page, '复习结果');
    // 第一题做错的不是最后那颗时，单元就全点亮过了，连成星座
    const formed = first !== LAST;
    expect((await dialog(page).getByText(/^连成了「.+座」！$/).count()) === (formed ? 1 : 0), `${formed ? '应该' : '不应该'}连成星座`);
    await backToMap(page).click();
    expect((await panel(page).getByText('完成了').count()) === 3, '三个任务都应该完成');

    // 星座册
    await tab(page, '星星').click();
    await panel(page).getByRole('button', { name: `我的星座册（连成了 ${formed ? 1 : 0} 个）` }).click();
    await dialog(page).getByText(LAST.book.unit).waitFor();
    await look(page, '星座册');
    await button(dialog(page), '关闭').click();

    // 做到一半退出：两道都答过的知识点照算，其余只记错题。这里只答了一道错的
    await tab(page, '今天').click();
    if (await card.count()) {
      await card.getByRole('button', { name: /^混着做/ }).click();
      const events = await recordCount(page);
      await answer(page, false);
      await button(dialog(page), '关闭').click();
      await dialog(page).waitFor({ state: 'detached' });
      expect((await recordCount(page)) === events + 1, `中途退出应该只多一条错题，实际多了 ${(await recordCount(page)) - events} 条`);
    } else add('还有变暗的，应该能再复习一组');

    // 家长看错因、改错因
    await enterParent(page);
    await panel(page).getByRole('tab', { name: '错题' }).click();
    const causes = panel(page).getByText(/^最近 30 天做错/);
    expect((await causes.innerText()).endsWith('做错 3 道：算错了 1 道，看错题 1 道，没标 1 道。'), `错因小结不对：${await causes.innerText()}`);
    await panel(page).getByRole('button', { name: /^标错因/ }).first().click();
    await button(panel(page).getByRole('group', { name: /^是怎么错的：/ }), '不会').click();
    await panel(page).getByText('做错 3 道：不会 1 道，算错了 1 道，看错题 1 道。').waitFor();
    await look(page, '家长错题');
  } finally {
    await browser?.close();
    await app.remove();
  }
});
