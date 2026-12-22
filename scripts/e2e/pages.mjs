// 启动开发服务器，在两种宽度下检查页面，输出文字结论。需要环境里已装好 playwright。
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const webPort = 5199;
const apiPort = 8799;
const base = `http://localhost:${webPort}`;
const sizes = [
  { width: 1180, height: 820 },
  { width: 390, height: 800 },
];
const problems = [];

const dataDir = mkdtempSync(join(tmpdir(), 'kg-e2e-'));
const server = spawn(process.execPath, [fileURLToPath(new URL('dev.mjs', import.meta.url))], {
  env: { ...process.env, WEB_PORT: String(webPort), PORT: String(apiPort), DATA_DIR: dataDir },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (chunk) => (log += chunk));
server.stderr.on('data', (chunk) => (log += chunk));

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) break;
    try {
      // 经网页服务器访问接口，两个都起来了才算
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {
      // 还没起来
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error(`开发服务器没有启动：\n${log}`);
}

/** 在页面里找横向滚动、过小的点击区域和没有名字的按钮 */
function inspect() {
  const found = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) found.push(`页面横向滚动（${root.scrollWidth} > ${root.clientWidth}）`);
  const dialog = document.querySelector('dialog[open]');
  if (dialog && dialog.scrollWidth > dialog.clientWidth) found.push('弹层横向滚动');

  const scope = dialog ?? document;
  for (const element of scope.querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"], [role="tab"]')) {
    // 勾选框和单选框点整行标签都行，量标签
    const target = element.matches('[type="checkbox"], [type="radio"]') ? (element.closest('label') ?? element) : element;
    const box = target.getBoundingClientRect();
    if (!box.width || !box.height || getComputedStyle(target).visibility === 'hidden') continue;
    const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
    const what = `${element.tagName.toLowerCase()} “${name || element.getAttribute('type') || ''}”`;
    // 容许不到 1 像素的取整误差
    if (box.width < 43.5 || box.height < 43.5) found.push(`可点区域小于 44：${what} ${Math.round(box.width)}x${Math.round(box.height)}`);
    if (element.matches('button, [role="button"], [role="tab"]') && !name && !element.getAttribute('title')) {
      found.push(`按钮没有名字：${element.outerHTML.slice(0, 80)}`);
    }
  }
  return found;
}

async function checkSheet(page, note) {
  const opener = page.getByRole('button', { name: '打开弹层', exact: true });
  const dialog = page.locator('dialog[open]');
  await opener.click();
  await dialog.waitFor();
  if (!(await page.evaluate(() => document.activeElement?.closest('dialog')))) note('弹层打开后焦点没有进去');
  for (const problem of await page.evaluate(inspect)) note(`弹层里${problem}`);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' }).catch(() => note('按 Esc 弹层没有关'));
  if (!(await opener.evaluate((button) => button === document.activeElement))) note('弹层关掉后焦点没有回到原处');

  await opener.click();
  await dialog.waitFor();
  await page.mouse.click(2, 2);
  await dialog.waitFor({ state: 'detached', timeout: 2000 }).catch(() => note('点外面弹层没有关'));

  await page.getByRole('button', { name: '打开点外面不关的弹层' }).click();
  await dialog.waitFor();
  await page.mouse.click(2, 2);
  if ((await dialog.count()) !== 1) note('设置了点外面不关，弹层还是关了');
  else await page.getByRole('button', { name: '关闭', exact: true }).last().click();
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  for (const viewport of sizes) {
    for (const path of ['/', '/styleguide']) {
      const page = await browser.newPage({ viewport });
      page.setDefaultTimeout(10_000);
      const where = `${path} ${viewport.width}x${viewport.height}`;
      const before = problems.length;
      const note = (problem) => problems.push(`${where}：${problem}`);
      page.on('console', (message) => message.type() === 'error' && note(`控制台报错 ${message.text()}`));
      page.on('pageerror', (error) => note(`页面报错 ${error.message}`));

      await page.goto(base + path, { waitUntil: 'networkidle' });
      await page.locator('h1').waitFor();
      for (const problem of await page.evaluate(inspect)) note(problem);
      if (path === '/styleguide') {
        await checkSheet(page, note);
        // 一、二年级尺寸再查一遍
        await page.getByLabel('一、二年级大字').check();
        for (const problem of await page.evaluate(inspect)) note(`大字模式下${problem}`);
      }
      console.log(`${where}：${problems.length === before ? '通过' : `${problems.length - before} 个问题`}`);
      await page.close();
    }
  }
} catch (error) {
  problems.push(error.message);
} finally {
  await browser?.close();
  server.kill();
  await new Promise((done) => (server.exitCode !== null || server.signalCode ? done() : server.once('exit', done)));
  rmSync(dataDir, { recursive: true, force: true });
}

for (const problem of problems) console.error(problem);
console.log(problems.length ? `页面检查发现 ${problems.length} 个问题` : '页面检查通过');
process.exitCode = problems.length ? 1 : 0;
