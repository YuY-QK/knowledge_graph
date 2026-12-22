// 测更新流程：发布新版本后页面不自动刷新，点了“现在更新”才切换
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, freePort, report, root, startServer } from './lib.mjs';

await report('更新检查', async (add) => {
  const temp = mkdtempSync(join(tmpdir(), 'kg-update-'));
  const webDir = join(temp, 'web');
  const build = (id) => {
    const result = spawnSync('npx', ['vite', 'build', 'apps/web', '--outDir', webDir, '--emptyOutDir'], {
      cwd: root,
      env: { ...process.env, KG_BUILD_ID: id },
      encoding: 'utf8',
    });
    if (result.status !== 0) throw new Error(`构建失败：${result.stderr}`);
  };
  const expect = (ok, what) => ok || add(what);
  let server;
  let context;
  try {
    build('one');
    const port = await freePort();
    const base = `http://localhost:${port}`;
    server = await startServer(
      'npm',
      ['start', '--silent'],
      { PORT: String(port), DATA_DIR: join(temp, 'data'), WEB_DIR: webDir },
      `${base}/api/health`,
    );
    context = await chromium.launchPersistentContext(join(temp, 'profile'));
    const page = context.pages()[0] ?? (await context.newPage());
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => add(`页面报错 ${error.message}`));
    page.on('console', (message) => message.type() === 'error' && add(`控制台报错 ${message.text()}`));
    const shells = () => page.evaluate(async () => (await caches.keys()).filter((n) => n.startsWith('kg-shell-')));
    const offered = page.getByText('有新版本');

    await page.goto(base);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    const [first] = await shells();
    expect(!(await offered.count()), '第一次安装不应该提示更新');
    await page.evaluate(async () => {
      await caches.open('someone-else');
      window.notReloaded = true;
    });

    build('two');
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await offered.waitFor();
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => window.notReloaded), '有新版本时不应该自动刷新');
    expect((await shells()).length === 2, '确认前新旧两份缓存都在');

    await page.reload();
    await offered.waitFor();
    expect((await shells()).includes(first), '只刷新页面不应该切换版本');

    await page.evaluate(() => (window.notReloaded = true));
    await page.getByRole('button', { name: '现在更新' }).click();
    await page.waitForFunction(() => !window.notReloaded);
    await page.getByRole('button', { name: '设备测试' }).waitFor();
    const after = await shells();
    expect(after.length === 1 && after[0] !== first, `切换后应该只剩新版本的缓存，实际：${after.join('、')}`);
    expect(await page.evaluate(() => caches.has('someone-else')), '不应该清掉别人的缓存');
    expect(!(await offered.count()), '切换后不应该再提示');
  } finally {
    await context?.close();
    await server?.stop();
    rmSync(temp, { recursive: true, force: true });
  }
});
