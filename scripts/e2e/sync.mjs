// 同步：真的起服务，两台设备（两个独立的浏览器环境）互相看得到；断网、删除、码不对都试。连新设备、取消设备在 access.mjs
import { chromium, inspect, report } from './lib.mjs';
import { appServer, button, comeBack, dialog, drafts, enterParent, fillKid, finishQuiz, firstRun, giveCode, joinHome, linked, openTitled, panel, prepare, recordCount, saveLearned, startQuiz, step, tab, SYNC_CODE, typePin, asKid, user, PIN, viewKid } from './app-lib.mjs';

process.env.SYNC_CODE = SYNC_CODE;

const records = (page) =>
  page.evaluate(async () => {
    const wait = (request) => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await wait(indexedDB.open('kg'));
    const tx = db.transaction(['records', 'outbox']);
    const [all, waiting] = await Promise.all([wait(tx.objectStore('records').getAll()), wait(tx.objectStore('outbox').count())]);
    db.close();
    return { waiting, all: all.map((one) => JSON.stringify([one.type, one.id, one.deleted, Object.entries(one.fields).sort()])).sort() };
  });
const same = async (one, two) => {
  let last;
  for (let i = 0; i < 40; i++) {
    const [a, b] = (last = [await records(one), await records(two)]);
    if (a.waiting === 0 && b.waiting === 0 && JSON.stringify(a.all) === JSON.stringify(b.all)) return true;
    await comeBack(i % 2 ? one : two);
    await one.waitForTimeout(150);
  }
  console.error(`待上传 ${last.map(({ waiting }) => waiting)}，记录 ${last.map(({ all }) => all.length)}`);
  return false;
};

await report('同步检查', async (add) => {
  const app = await appServer('sync');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const open = async (viewport) => {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      // 断网、码不对时浏览器自己会往控制台写一行，不算问题
      await prepare(page, (problem) => /Failed to load resource/.test(problem) || add(problem));
      await page.goto(app.base);
      return { context, page };
    };
    const { context: padContext, page: pad } = await open({ width: 1180, height: 820 });
    const { page: pc } = await open({ width: 1440, height: 900 });

    // iPad 上先有数据，再连
    await firstRun(pad, { name: '小宝', grade: 1, ticks: ['10以内的加法'] });
    await enterParent(pad);
    await tab(pad, '设置').click();
    await button(panel(pad), '连上同步').click();
    await giveCode(pad, 'wrong-code-1');
    await dialog(pad).getByText('同步码不对').waitFor();
    for (const problem of await pad.evaluate(inspect)) add(`填同步码：${problem}`);
    await giveCode(pad);
    await linked(pad);
    await panel(pad).getByText('都传好了').waitFor();
    for (const problem of await pad.evaluate(inspect)) add(`设置：${problem}`);

    // 电脑是新的：家里已经在用了，就只能先输家长密码，连上就看得到
    await pc.reload();
    await joinHome(pc, pad);
    await user(pc, '小宝').waitFor();
    expect(await same(pad, pc), '连上以后两边应该一样');
    // 家长密码也过来了
    await enterParent(pc);

    // iPad 断网做题，电脑同时记错题；联网后一条不少
    await asKid(pad, '小宝');
    await padContext.setOffline(true);
    await openTitled(pad, '10以内的加法');
    await startQuiz(pad);
    await finishQuiz(pad, [0]);
    await button(dialog(pad), '关闭').first().click();
    await tab(pc, '错题').click();
    await panel(pc).getByLabel('哪个知识点').selectOption({ label: '10以内的加法' });
    await panel(pc).getByRole('button', { name: '记下来，找根源' }).click();
    await panel(pc).getByText('记下来了').waitFor();
    await pad.getByText(/还有 \d+ 项没传完。\s*连不上服务器/).waitFor();
    const before = await recordCount(pad);
    await pad.reload();
    await pad.getByText(/还有 \d+ 项没传完/).waitFor();
    expect((await recordCount(pad)) === before, '断网重开，记录应该都在');
    await padContext.setOffline(false);
    expect(await same(pad, pc), '联网后两边应该一样');
    expect((await panel(pc).getByRole('heading', { name: /^错题记录（3 道没订正）$/ }).count()) === 1, '电脑上应该看到 iPad 做错的 2 道，加上自己记的 1 道');
    expect((await pad.getByText(/没传完/).count()) === 0, '传完了就不提示');

    // 电脑上再加一个孩子，iPad 不用刷新就看得到
    await tab(pc, '孩子').click();
    await panel(pc).getByRole('button', { name: /添加/ }).first().click();
    await fillKid(pc, '大宝', 3);
    await saveLearned(pc);
    await same(pad, pc);
    await user(pad, '大宝').waitFor();

    // iPad 上小宝的讲解写到一半：没交的不同步
    await asKid(pad, '小宝');
    await openTitled(pad, '10以内的加法');
    await step(pad, '讲').click();
    await button(panel(pad), '开始讲').click();
    await button(dialog(pad), '写下来').click();
    await dialog(pad).getByRole('textbox').fill('写到一半');
    await button(dialog(pad), '关闭').click();
    await button(dialog(pad), '先关掉').click();
    await dialog(pad).waitFor({ state: 'detached' });
    expect((await drafts(pad)) === 1 && (await drafts(pc)) === 0, '没交的讲解应该只在写的那台设备上');

    // 服务重启，数据还在；在电脑上删掉孩子，iPad 上也没了
    await app.stop();
    await app.restart();
    await tab(pc, '孩子').click();
    await viewKid(pc, '小宝');
    await button(panel(pc), '删除小宝').click();
    await button(dialog(pc), '删除小宝').click();
    await typePin(pc, PIN);
    await dialog(pc).getByText('连了同步的设备，下次联网打开时删掉').waitFor();
    await button(dialog(pc), '好的').click();
    expect(await same(pad, pc), '删除后两边应该一样');
    await user(pad, '小宝').waitFor({ state: 'detached' });
    await pad.waitForTimeout(200);
    expect((await drafts(pad)) === 0, '孩子删掉以后，没交的讲解也不应该留着');

    // 不再同步：各记各的，数据留着
    await enterParent(pad);
    await tab(pad, '设置').click();
    await button(panel(pad), '这台设备不再同步').click();
    await button(panel(pad), '再点一次，不再同步').click();
    await button(panel(pad), '连上同步').waitFor();
    expect((await user(pad, '大宝').count()) === 1, '不再同步，数据应该还在');
  } finally {
    await browser?.close();
    await app.remove();
  }
});
