// 家长密码：以前填同步码的设备换过来、陌生设备进不来、忘了 4 位密码、服务器上的备份、取消一台设备
import { chromium, inspect, report } from './lib.mjs';
import {
  appServer, button, comeBack, confirmPassword, dialog, enterParent, firstRun, giveSitePassword, linked, makePassword, panel, prepare, recordCount, SYNC_CODE, tab, typePin, user,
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

await report('家长密码检查', async (add) => {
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

    // 两台都是以前填同步码的：更新以后照旧能用
    await firstRun(pad, { name: '小宝', grade: 1, ticks: ['10以内的加法'] });
    for (const page of [pad, pc]) {
      await oldWay(page);
      await page.reload();
    }
    await settings(pad);
    await panel(pad).getByText('都传好了').waitFor();
    await comeBack(pc);
    await user(pc, '小宝').waitFor();
    await look(pad, '还没设家长密码');

    // 在 iPad 上设家长密码：不用再填同步码
    await button(panel(pad), '设家长密码').click();
    expect((await dialog(pad).getByLabel('同步码（后台的 SYNC_CODE）').count()) === 0, '填过同步码的，设密码时不用再填');
    await dialog(pad).getByLabel('新的家长密码（至少 10 位）').fill('短');
    expect(await button(dialog(pad), '设好，连上').isDisabled(), '太短不能设');
    await look(pad, '设家长密码');
    await makePassword(pad, { code: null, name: '客厅 iPad' });
    await linked(pad);
    await panel(pad).getByText('客厅 iPad（这一台）').waitFor();
    expect(!(await meta(pad, 'syncCode')), '设好以后，设备上不留同步码');

    // 另一台：说明要输家长密码，记录还在；输错说不对
    await comeBack(pc);
    await pc.getByText('服务器要输一次家长密码').waitFor();
    expect((await user(pc, '小宝').count()) === 1, '没输密码前，本机的记录应该还在');
    await settings(pc);
    await button(panel(pc), '重新连上').click();
    await giveSitePassword(pc, { password: 'not-this-one' });
    await dialog(pc).getByText('家长密码不对').waitFor();
    await look(pc, '输家长密码');
    await giveSitePassword(pc, { name: '书房电脑' });
    await linked(pc);
    await panel(pc).getByText('都传好了').waitFor();

    // 陌生人打开网址：只看到输密码；手机尺寸
    const { page: phone, context: phoneContext } = await open({ width: 390, height: 800 });
    await button(phone, '输家长密码').waitFor();
    expect((await button(phone, '添加孩子').count()) === 0, '没连上的设备不该能添加孩子');
    await look(phone, '陌生设备');
    await button(phone, '输家长密码').click();
    await giveSitePassword(phone, { name: '旧手机' });
    await linked(phone);
    await user(phone, '小宝').waitFor();
    expect((await phoneContext.cookies()).every(({ httpOnly }) => httpOnly), '凭证应该是网页读不到的');

    // 忘了 4 位密码：输家长密码重设，另一台也跟着换
    await user(phone, '家长').click();
    await button(dialog(phone), '忘了 4 位密码').click();
    await look(phone, '忘了 4 位密码');
    await confirmPassword(dialog(phone), '重设 4 位密码');
    await dialog(phone).getByRole('heading', { name: '设 4 位密码' }).waitFor();
    await typePin(phone, '1357');
    await dialog(phone).getByRole('heading', { name: '再输一次' }).waitFor();
    await typePin(phone, '1357');
    await tab(phone, '待办').waitFor();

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
    await dialog(pad).getByRole('button', { name: /^\d+ 月 \d+ 日$/ }).first().click();
    await look(pad, '服务器上的备份');
    await confirmPassword(dialog(pad), '打开这份备份');
    await dialog(pad).getByText(/的备份，有 \d+ 条记录/).waitFor();
    await dialog(pad).getByRole('button', { name: '关闭' }).first().click();

    // 取消手机：它清掉数据，回到输密码；别的设备照常
    await settingsAgain(pad);
    await button(panel(pad), '取消授权：旧手机').click();
    await look(pad, '取消授权');
    await confirmPassword(panel(pad), '取消“旧手机”');
    await panel(pad).getByText('取消了“旧手机”').waitFor();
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

    // 没联网不能删孩子，说清楚原因
    await tab(pad, '设置').click();
    await pad.context().setOffline(true);
    await button(panel(pad), '清空全部数据').click();
    await button(dialog(pad), '清空全部数据').click();
    await confirmPassword(dialog(pad), '清空全部数据');
    await dialog(pad).getByText('连不上服务器。这一步要联网').waitFor();
    await look(pad, '没联网不能删');
  } finally {
    await browser?.close();
    await app.remove();
  }
});

/** 设备列表是打开“设置”时取的：换一下标签再回来 */
async function settingsAgain(page) {
  await tab(page, '待办').click();
  await tab(page, '设置').click();
}
