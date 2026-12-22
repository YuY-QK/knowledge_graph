// 预览版：放在 GitHub Pages 子目录、没有服务器配合时，断网重开也能用
import { spawnSync } from 'node:child_process';
import { createReadStream, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium, freePort, inspect, report, root } from './lib.mjs';

const BASE = '/knowledge_graph/app/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

await report('预览版检查', async (add) => {
  const temp = mkdtempSync(join(tmpdir(), 'kg-preview-'));
  const web = join(temp, 'web');
  const port = await freePort();
  const url = `http://localhost:${port}${BASE}`;
  const outside = [];
  // 和 GitHub Pages 一样：只有真实存在的文件，找不到就 404
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, url);
    if (!pathname.startsWith(BASE)) outside.push(pathname);
    const file = join(web, pathname.slice(BASE.length) || 'index.html');
    const found = pathname.startsWith(BASE) && statSync(file, { throwIfNoEntry: false })?.isFile();
    response.writeHead(found ? 200 : 404, { 'content-type': TYPES[extname(file)] ?? 'text/plain' });
    if (found) createReadStream(file).pipe(response);
    else response.end();
  });
  let context;
  const launch = async (offline) => {
    context = await chromium.launchPersistentContext(join(temp, 'profile'), { viewport: { width: 820, height: 1180 }, offline });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
    const page = context.pages()[0] ?? (await context.newPage());
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => add(`页面报错 ${error.message}`));
    page.on('console', (message) => message.type() === 'error' && add(`控制台报错 ${message.text()}`));
    await page.goto(url);
    await page.getByRole('button', { name: '设备测试' }).click();
    return page;
  };
  const notes = (page) => page.getByRole('list', { name: '记录' }).getByRole('listitem');
  try {
    const built = spawnSync('npm', ['run', 'build:preview', '--silent', '--', web], { cwd: root, encoding: 'utf8' });
    if (built.status !== 0) throw new Error(`构建失败：${built.stderr}`);
    await new Promise((done) => server.listen(port, done));
    let page = await launch(false);
    await page.getByText('离线外壳：已就绪').waitFor();
    if (await page.getByText('测试码').count()) add('预览版不应该出现测试码');
    if (await page.getByText('服务器测试').count()) add('预览版不应该出现服务器测试');
    await context.setOffline(true);
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: '记一条' }).click();
      await notes(page).nth(i).waitFor();
    }
    await context.close();
    server.closeAllConnections();
    await new Promise((done) => server.close(done));

    page = await launch(true);
    await notes(page).nth(2).waitFor();
    await page.locator('section', { hasText: '2. 离线保存' }).locator('header').getByText('通过', { exact: false }).waitFor();
    for (const problem of await page.evaluate(inspect)) add(problem);
    await page.getByRole('button', { name: '复制结果' }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    if (!text.includes('3. 离线保存：通过')) add(`复制的结果不对：\n${text}`);
    if (outside.some((path) => path !== '/favicon.ico')) add(`请求了子目录以外的地址：${outside.join('、')}`);
  } finally {
    await context?.close();
    server.close();
    rmSync(temp, { recursive: true, force: true });
  }
});
