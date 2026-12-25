// 启动开发服务器，在两种宽度下检查页面
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, freePort, inspect, report, startServer } from './lib.mjs';

const sizes = [
  { width: 1180, height: 820 },
  { width: 390, height: 800 },
];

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

await report('页面检查', async (add) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'kg-e2e-'));
  const webPort = await freePort();
  const apiPort = await freePort();
  const base = `http://localhost:${webPort}`;
  let server;
  let browser;
  try {
    // 经网页服务器访问接口，两个都起来了才算
    server = await startServer(
      process.execPath,
      ['scripts/dev.mjs'],
      { WEB_PORT: String(webPort), PORT: String(apiPort), DATA_DIR: dataDir },
      `${base}/api/health`,
    );
    browser = await chromium.launch();
    for (const viewport of sizes) {
      for (const path of ['/', '/styleguide', '/#/check']) {
        const page = await browser.newPage({ viewport });
        page.setDefaultTimeout(10_000);
        const where = `${path} ${viewport.width}x${viewport.height}`;
        let count = 0;
        const note = (problem) => {
          count += 1;
          add(`${where}：${problem}`);
        };
        page.on('console', (message) => message.type() === 'error' && note(`控制台报错 ${message.text()}`));
        page.on('pageerror', (error) => note(`页面报错 ${error.message}`));

        await page.goto(base + path, { waitUntil: 'networkidle' });
        await page.locator('h1').waitFor();
        // 首页要等读完本机数据
        if (path === '/') await page.getByRole('link', { name: '设备测试' }).waitFor();
        for (const problem of await page.evaluate(inspect)) note(problem);
        if (path === '/styleguide') {
          await checkSheet(page, note);
          // 一、二年级尺寸再查一遍
          await page.getByLabel('一、二年级大字').check();
          for (const problem of await page.evaluate(inspect)) note(`大字模式下${problem}`);
        }
        // 开发模式不注册 service worker
        if (await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)) {
          note('开发模式不应该注册 service worker');
        }
        console.log(`${where}：${count ? `${count} 个问题` : '通过'}`);
        await page.close();
      }
    }
  } finally {
    await browser?.close();
    await server?.stop();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
