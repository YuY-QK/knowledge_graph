// 互动页面：放进和应用里一样的隔离框，三种尺寸都打开一遍，每个按钮和滑块动一下，不报错、不撑出去、不连网，标记对准刻度；
// 再在应用里走一遍：断网时孩子从知识卡片打开，家长给知识点换一个
import { readFileSync } from 'node:fs';
import { assembleLab } from '../../apps/web/src/data/labs/assemble.ts';
import { appServer, button, dialog, enterParent, firstRun, openTitled, panel, prepare, step, tab } from './app-lib.mjs';
import { offMarks } from './lab-marks.mjs';
import { chromium, inspect, report } from './lib.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const labs = JSON.parse(read('packages/content/labs.json')).flatMap((page) => page.parts.map((part) => ({ page: page.id, part: part.id, title: `${page.title}：${part.title}`, name: part.title })));
const TEN = labs.find((lab) => lab.page === 'carry-add');
const CLOCK = labs.find((lab) => lab.page === 'clock');
const SIZES = [
  { name: '横屏', width: 1164, height: 740 },
  { name: '竖屏', width: 804, height: 1100 },
  { name: '手机', width: 374, height: 760 },
];
const AT_ONCE = 4;

/** 页面自己会随机出题，固定下来，每次检查的都是同一套 */
function fixRandom() {
  let seed = 7;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** 在页面里跑：有没有横向滚动，图形有没有撑出实验台 */
function spill() {
  const found = [];
  const shown = [...document.querySelectorAll('.lesson-hero, .lesson-footer, [data-quiz], .lesson-section')].filter((one) => one.getClientRects().length);
  if (shown.length !== 1) found.push(`应该只留一个操作台，实际 ${shown.length} 块`);
  const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (over > 1) found.push(`横向超出 ${over}`);
  for (const stage of document.querySelectorAll('.lab-stage')) {
    const box = stage.getBoundingClientRect();
    const clipped = (one) => one !== stage && (getComputedStyle(one).overflowX !== 'visible' || clipped(one.parentElement));
    for (const one of stage.querySelectorAll('*')) {
      const { left, right, width } = one.getBoundingClientRect();
      const out = Math.round(Math.max(right - box.right, box.left - left));
      if (width && out > 1 && !clipped(one.parentElement)) found.push(`${one.getAttribute('class') ?? one.tagName} 撑出实验台 ${out}`);
    }
  }
  return found.slice(0, 3);
}

/** 在页面里跑：能动的都动一下，返回有几个 */
function tryAll() {
  const live = [...document.querySelectorAll('main button, main input, main select, main [role="button"]')].filter((one) => !one.disabled && one.getClientRects().length);
  for (const one of live) {
    if (!one.isConnected) continue;
    if (one.type === 'range') {
      for (const value of [one.max, one.min]) {
        one.value = value;
        one.dispatchEvent(new Event('input', { bubbles: true }));
        one.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else if (one.tagName === 'SELECT') {
      one.selectedIndex = one.options.length - 1;
      one.dispatchEvent(new Event('change', { bubbles: true }));
    } else one.click();
  }
  return live.length;
}

async function everyPage(browser, problem) {
  const waiting = [...labs];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      const page = await browser.newPage();
      await page.addInitScript(fixRandom);
      let now = '';
      page.on('pageerror', (error) => problem(`${now}：${error.message}`));
      page.on('console', (message) => message.type() === 'error' && problem(`${now}：${message.text()}`));
      page.on('request', (request) => /^https?:/.test(request.url()) && problem(`${now} 想连网：${request.url()}`));
      await page.setContent('<body style="margin:0"><iframe sandbox="allow-scripts" style="display:block;border:0;width:100vw;height:100vh"></iframe>');
      for (let lab = waiting.shift(); lab; lab = waiting.shift()) {
        now = lab.title;
        const html = assembleLab(read(`apps/web/labs/pages/${lab.page}.html`), lab.part, (name) => read(`apps/web/labs/assets/${name}`));
        if (/(?:src|href)="(?!#|data:)/.test(html)) problem(`${now}：还引用着别的文件`);
        await page.evaluate((text) => new Promise((done) => {
          const frame = document.querySelector('iframe');
          frame.onload = done;
          frame.srcdoc = text;
        }), html);
        const frame = page.frames()[1];
        for (const size of SIZES) {
          await page.setViewportSize(size);
          for (const one of await frame.evaluate(spill)) problem(`${now} ${size.name}：${one}`);
          for (const one of await frame.evaluate(offMarks)) problem(`${now} ${size.name}：${one}`);
        }
        if ((await frame.evaluate(tryAll)) === 0) problem(`${now}：没有能动的东西`);
        for (const one of await frame.evaluate(spill)) problem(`${now} 动过以后：${one}`);
      }
    }),
  );
}

async function inApp(browser, problem) {
  const app = await appServer('labs');
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  try {
    const page = await context.newPage();
    await prepare(page, problem);
    const top = dialog(page).last();
    const inside = page.frameLocator('iframe').locator('main :is(button, [role="button"]):visible').first();

    // 第一次打开就断着网：页面得早就存在本机
    await page.goto(app.base);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await firstRun(page, { name: '小宝', grade: 1, ticks: ['6～10各数的认识', '5以内数的分与合'] });
    await context.setOffline(true);
    await app.stop();
    await openTitled(page, '9加几');
    await button(panel(page), '看懂了，去动手').click();
    await button(panel(page), '打开操作台').click();
    await inside.waitFor();
    if ((await top.getByRole('heading').innerText()) !== TEN.name) problem('9加几 打开的互动页面不对');
    for (const size of SIZES) {
      await page.setViewportSize(size);
      for (const one of await page.evaluate(inspect)) problem(`应用里打开 ${size.name}：${one}`);
    }
    await page.setViewportSize({ width: 1180, height: 820 });
    // 隔离框里的页面碰不到应用的数据
    const reached = await page.frames()[1].evaluate(() => {
      try {
        return Boolean(window.parent.document || localStorage);
      } catch {
        return false;
      }
    });
    if (reached) problem('互动页面能碰到应用的数据');
    await button(top, '关闭').click();
    await button(panel(page), '再玩一次').waitFor();

    // 家长换成“不用”，孩子的卡片上就没有了；再换一个别的
    await enterParent(page);
    await tab(page, '内容').click();
    const choose = async (label) => {
      await panel(page).getByRole('button', { name: '编辑：9加几', exact: true }).click();
      await dialog(page).getByLabel(/^动手做/).selectOption({ label });
    };
    await choose('不用');
    if (await button(dialog(page), '先打开看看').count()) problem('选了“不用”就不该有“先打开看看”');
    await button(dialog(page), '存好').click();
    await dialog(page).waitFor({ state: 'detached' });
    await panel(page).getByRole('button', { name: '9加几', exact: true }).click();
    await panel(page).getByRole('heading', { name: '9加几' }).waitFor();
    await step(page, '练').waitFor();
    if (await step(page, '做').count()) problem('选了“不用”，卡片上还有“做”这一步');
    await tab(page, '内容').click();
    await choose(CLOCK.title);
    await button(dialog(page), '先打开看看').click();
    await inside.waitFor();
    await page.keyboard.press('Escape');
    await top.getByRole('heading', { name: '编辑 · 9加几' }).waitFor();
    await button(dialog(page), '存好').click();
    await dialog(page).waitFor({ state: 'detached' });
    await panel(page).getByRole('button', { name: '9加几', exact: true }).click();
    await step(page, '做').click();
    await button(panel(page), '打开操作台').click();
    await top.getByRole('heading', { name: CLOCK.name }).waitFor();
  } finally {
    await context.close();
    await app.remove();
  }
}

await report('互动页面', async (problem) => {
  const browser = await chromium.launch();
  try {
    await Promise.all([everyPage(browser, problem), inApp(browser, problem)]);
  } finally {
    await browser.close();
  }
});
