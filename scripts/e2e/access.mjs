// 连设备：以前填同步码的自动换过来、陌生设备进不来、用家长密码连新设备、忘了密码、服务器上的备份、取消一台设备
import { chromium, inspect, report } from './lib.mjs';
import {
  appServer, button, comeBack, dialog, enterParent, firstRun, giveCode, linked, panel, PIN, prepare, recordCount, SYNC_CODE, tab, typePin, user,
} from './app-lib.mjs';

process.env.SYNC_CODE = SYNC_CODE;
const SHOTS = process.env.SHOTS;

/** 当作以前就填过同步码的设备 */
const oldWay = (page) =>
  page.evaluate(
    (code) =>
      new Promise((done) => {
        indexedDB.open('kg').onsuccess = ({ target }) => {
          const tx = target.result.transaction('meta', 'readwrite');
          tx.objectStore('meta').put(code, 'syncCode');
          tx.oncomplete = () => done(target.result.close());
        };
      }),
    SYNC_CODE,
  );
const meta = (page, key) =>
  page.evaluate(
    (key) =>
      new Promise((done) => {
        indexedDB.open('kg').onsuccess = ({ target }) => {
          target.result.transaction('meta').objectStore('meta').get(key).onsuccess = (event) => {
            done(event.target.result);
            target.result.close();
          };
        };
      }),
    key,
  );

await report('连设备检查', async (add) => {
  const app = await appServer('access');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const open = async (viewport) => {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await prepare(page, (problem) => /Failed to load resource/.test(problem) || add(problem));
      await page.goto(app.base);
      return { context, page };
    };
    const look = async (page, name) => {
      for (const problem of await page.evaluate(inspect)) add(`${name}：${problem}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
    };
    const settings = async (page) => {
      await enterParent(page);
      await tab(page, '设置').click();
    };
    const { page: pad } = await open({ width: 1180, height: 820 });
    const { page: pc } = await open({ width: 820, height: 1180 });

    // 两台都是以前填同步码的：更新以后什么都不用做，自动换成各自的凭证
    await firstRun(pad, { name: '小宝', grade: 1, ticks: ['10以内的加法'] });
    await oldWay(pad);
    await pad.reload();
    await settings(pad);
    await panel(pad).getByText('都传好了').waitFor();
    await oldWay(pc);
    await pc.reload();
    await user(pc, '小宝').waitFor();
    for (const page of [pad, pc]) expect(!(await meta(page, 'syncCode')) && (await meta(page, 'syncAllowed')), '换好以后，设备上不该留着同步码');
    await panel(pad).getByText('电脑（这一台）').waitFor();
    await look(pad, '设备列表');

    // 陌生人打开网址：只看到输密码；没点“连新设备”，密码对也不收。手机尺寸
    const { page: phone, context: phoneContext } = await open({ width: 390, height: 800 });
    await button(phone, '输家长密码').waitFor();
    expect((await button(phone, '添加孩子').count()) === 0, '没连上的设备不该能添加孩子');
    await look(phone, '陌生设备');
    await button(phone, '输家长密码').click();
    await dialog(phone).getByText('在这里输 4 位家长密码').waitFor();
    await look(phone, '输家长密码');
    await typePin(phone, PIN);
    await dialog(phone).getByText('现在还不能连').waitFor();
    await look(phone, '还不能连');

    // 在 iPad 上点“连新设备”：输错说还能试几次，输对就连上
    await button(panel(pad), '连新设备').click();
    await panel(pad).getByText('现在可以连新设备了').waitFor();
    await look(pad, '连新设备');
    await typePin(phone, '9999');
    await dialog(phone).getByText('密码不对，还能试 4 次').waitFor();
    await typePin(phone, PIN);
    await linked(phone);
    await user(phone, '小宝').waitFor();
    expect((await phoneContext.cookies()).every(({ httpOnly }) => httpOnly), '凭证应该是网页读不到的');
    // iPad 上不用刷新就看得到它
    await button(panel(pad), '取消授权：电脑 3').waitFor();
    await button(panel(pad), '连好了').click();

    // 忘了家长密码：填同步码重新设
    await user(phone, '家长').click();
    await button(dialog(phone), '忘了密码').click();
    await look(phone, '忘了家长密码');
    await giveCode(phone, 'wrong-code-1', '重新设家长密码');
    await dialog(phone).getByText('同步码不对').waitFor();
    await giveCode(phone, SYNC_CODE, '重新设家长密码');
    await dialog(phone).getByRole('heading', { name: '设置家长密码' }).waitFor();
    await typePin(phone, '1357');
    await dialog(phone).getByRole('heading', { name: '再输一次' }).waitFor();
    await typePin(phone, '1357');
    await tab(phone, '待办').waitFor();
    // 另一台也换成新的
    await phone.waitForTimeout(2_500);
    await comeBack(pc);
    await pc.waitForTimeout(500);
    await enterParent(pc, '1357');

    // 服务器上的备份：误删以后找得回来
    await tab(pad, '错题').click();
    await panel(pad).getByLabel('哪个知识点').selectOption({ label: '10以内的加法' });
    await panel(pad).getByRole('button', { name: '记下来，找根源' }).click();
    await panel(pad).getByText('记下来了').waitFor();
    await tab(pad, '设置').click();
    await panel(pad).getByText(/服务器上次自动备份：/).waitFor();
    await look(pad, '设置');
    await button(panel(pad), '从备份恢复').click();
    await button(dialog(pad), '用服务器上自动存的').click();
    await look(pad, '服务器上的备份');
    await dialog(pad).getByRole('button', { name: /^\d+ 月 \d+ 日$/ }).first().click();
    await dialog(pad).getByText(/的备份，有 \d+ 条记录/).waitFor();
    await dialog(pad).getByRole('button', { name: '关闭' }).first().click();

    // 取消手机：它清掉数据，回到输密码；别的设备照常
    await comeBack(pad);
    await tab(pad, '待办').click();
    await tab(pad, '设置').click();
    await button(panel(pad), '取消授权：电脑 3').click();
    await look(pad, '取消授权');
    await button(panel(pad), '取消“电脑 3”').click();
    await typePin(pad, '1357');
    await panel(pad).getByText('取消了“电脑 3”').waitFor();
    await comeBack(phone);
    await button(phone, '输家长密码').waitFor();
    expect((await recordCount(phone)) === 0, '取消授权后，那台上的记录应该清掉');
    await comeBack(pc);
    await pc.waitForTimeout(500);
    expect((await user(pc, '小宝').count()) === 1, '别的设备不受影响');

    // 本机数据被系统清掉、凭证还在：打开就接着用
    await pc.evaluate(() => new Promise((done) => {
      indexedDB.open('kg').onsuccess = ({ target }) => {
        const tx = target.result.transaction(['records', 'outbox', 'meta'], 'readwrite');
        for (const name of ['records', 'outbox', 'meta']) tx.objectStore(name).clear();
        tx.oncomplete = () => done(target.result.close());
      };
    }));
    await pc.reload();
    await user(pc, '小宝').waitFor();
  } finally {
    await browser?.close();
    await app.remove();
  }
});
