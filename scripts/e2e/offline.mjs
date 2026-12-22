// 对构建后的本机版测设备测试页：断网记录、重启应用、恢复上传、另一台设备看得到
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, freePort, inspect, report, startServer } from './lib.mjs';

const CODE = 'e2e-code-8317';
const viewport = { width: 820, height: 1180 };

await report('离线检查', async (add) => {
  const temp = mkdtempSync(join(tmpdir(), 'kg-offline-'));
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const start = () =>
    startServer(
      'npm',
      ['start', '--silent'],
      { PORT: String(port), DATA_DIR: join(temp, 'data'), CHECK_CODE: CODE },
      `${base}/api/health`,
    );
  const expect = (ok, what) => ok || add(what);
  let server;
  let context;
  let other;
  let online = true;

  const launch = async (offline) => {
    context = await chromium.launchPersistentContext(join(temp, 'profile'), { viewport, offline });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
    const page = context.pages()[0] ?? (await context.newPage());
    watch(page);
    return page;
  };
  const watch = (page) => {
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => add(`页面报错 ${error.message}`));
    page.on('console', (message) => online && message.type() === 'error' && add(`控制台报错 ${message.text()}`));
  };
  const section = (page, title) => page.locator('section', { has: page.getByRole('heading', { name: title }) });
  const verdict = (page, title, text) => section(page, title).locator('header').getByText(text).waitFor();
  const notes = (page) => page.getByRole('list', { name: '记录' }).getByRole('listitem');
  const enterCode = async (page) => {
    await page.getByLabel('测试码').fill(CODE);
    await page.getByRole('button', { name: '保存并连接' }).click();
    await page.getByText('能连上').waitFor();
  };

  try {
    server = await start();
    let page = await launch(false);
    await page.goto(`${base}/#/check`);
    await page.getByText('离线外壳：已就绪').waitFor();
    await enterCode(page);
    for (const problem of await page.evaluate(inspect)) add(`/check ${problem}`);

    // 断网并停掉服务器，页面只能靠缓存
    online = false;
    await context.setOffline(true);
    await server.stop();
    for (let i = 1; i <= 3; i++) {
      await page.getByRole('button', { name: '记一条' }).click();
      await notes(page).nth(i - 1).waitFor();
    }
    expect((await notes(page).getByText('只在本机').count()) === 3, '离线记的三条应该标“只在本机”');
    await context.close();

    page = await launch(true);
    await page.goto(`${base}/#/check`);
    await notes(page).nth(2).waitFor();
    expect((await notes(page).count()) === 3, '重开后应该还是三条');
    await page.getByText('重新打开后还在：✓ 做到了').waitFor();
    await verdict(page, '3. 离线保存', '还没测');
    const api = await page.evaluate(() => fetch('/api/health').then(() => 'answered', () => 'failed'));
    expect(api === 'failed', '/api 请求不应该从缓存返回');
    await page.goto(`${base}/some/other/page`);
    await page.getByRole('heading', { name: '知识星图' }).waitFor();
    await page.getByRole('button', { name: '设备测试' }).click();
    await notes(page).nth(2).waitFor();

    server = await start();
    await context.setOffline(false);
    online = true;
    await verdict(page, '3. 离线保存', '通过');
    expect((await notes(page).getByText('已上传').count()) === 3, '恢复联网后三条应该是“已上传”');

    other = await chromium.launch();
    const second = await other.newPage({ viewport: { width: 390, height: 800 } });
    watch(second);
    await second.goto(`${base}/#/check`);
    await enterCode(second);
    await notes(second).nth(2).waitFor();
    expect((await notes(second).count()) === 3, '另一台设备应该看到三条');
    for (const problem of await second.evaluate(inspect)) add(`/check 390 宽 ${problem}`);

    for (const button of await page.getByRole('button', { name: /^朗读/ }).all()) await button.click();
    for (const button of await page.getByRole('button', { name: '听到了' }).all()) await button.click();
    await verdict(page, '4. 朗读', '通过');
    await page.getByRole('button', { name: '开始测试' }).click();
    await verdict(page, '5. 服务器测试', '通过');
    await page.getByRole('button', { name: '复制结果' }).click();
    await page.getByText('已经复制').waitFor();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text.includes('3. 离线保存：通过') && text.includes('核对到 1000 条'), `复制的结果不对：\n${text}`);
    expect(!text.includes(CODE), '复制的结果里不能有测试码');
    for (const problem of await page.evaluate(inspect)) add(`/check 做完后 ${problem}`);
    await page.getByRole('link', { name: '返回首页' }).click();
    await page.getByRole('button', { name: '设备测试' }).waitFor();
    for (const problem of await page.evaluate(inspect)) add(`首页 ${problem}`);
  } finally {
    await other?.close();
    await context?.close();
    await server?.stop();
    rmSync(temp, { recursive: true, force: true });
  }
});
