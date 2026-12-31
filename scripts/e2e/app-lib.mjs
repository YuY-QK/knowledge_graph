// 家长流程和做题流程共用的步骤。全部通过界面操作，不往库里塞数据
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { answerFor } from '../vary-check.mjs';
import { freePort, startServer } from './lib.mjs';

export const PIN = '2580';

/** 起一个用临时目录的本机版服务 */
export async function appServer(tag) {
  const temp = mkdtempSync(join(tmpdir(), `kg-${tag}-`));
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const start = () => startServer('npm', ['start', '--silent'], { PORT: String(port), DATA_DIR: join(temp, 'data') }, `${base}/api/health`);
  let server = await start();
  return {
    base,
    temp,
    stop: () => server.stop(),
    restart: async () => (server = await start()),
    remove: async () => {
      await server.stop();
      rmSync(temp, { recursive: true, force: true });
    },
  };
}

/** 页面报错要记下来；能让写记录失败；朗读记到 window.spoken */
export async function prepare(page, add) {
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => add(`页面报错 ${error.message}`));
  page.on('console', (message) => message.type() === 'error' && add(`控制台报错 ${message.text()}`));
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      // half：这一组里先写进一条，第二条出错
      if (window.failWrites === 'half' && this.name === 'records' && window.written++ > 0) throw new Error('测试：写到一半出错');
      const request = put.apply(this, args);
      if (window.failWrites === true && this.name === 'records') this.transaction.abort();
      return request;
    };
    window.spoken = [];
    if ('speechSynthesis' in window) speechSynthesis.speak = (utterance) => window.spoken.push(utterance.text);
    // 合成好的声音不真的放，马上当作放完了；scripts/e2e/voices.mjs 里真的放
    HTMLMediaElement.prototype.play = function () {
      const { text } = this.dataset;
      if (text !== undefined) window.spoken.push(text);
      setTimeout(() => text !== undefined && this.dispatchEvent(new Event('ended')));
      return Promise.resolve();
    };
  });
}

export const failWrites = (page, on) => page.evaluate((value) => {
  window.failWrites = value;
  window.written = 0;
}, on);

/** 本机库里现在有几条记录 */
export const recordCount = (page) =>
  page.evaluate(async () => {
    const wait = (request) => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await wait(indexedDB.open('kg'));
    const count = await wait(db.transaction('records').objectStore('records').count());
    db.close();
    return count;
  });

/** 这台设备上还留着几份没交的讲解 */
export const drafts = (page) => page.evaluate(() => new Promise((resolve) => {
  const opening = indexedDB.open('kg');
  opening.onsuccess = () => {
    const reading = opening.result.transaction('meta').objectStore('meta').getAll(IDBKeyRange.bound('draft/', 'draft/\uffff'));
    reading.onsuccess = () => {
      opening.result.close();
      resolve(reading.result.length);
    };
  };
}));

export const dialog = (page) => page.locator('dialog[open]');
export const panel = (page) => page.getByRole('region', { name: '内容' });
export const who = (page) => page.getByRole('navigation', { name: '使用者' });
/** 有讲解等评价时，名字后面多一句“，N 个讲解等你评价” */
const named = (name) => new RegExp(`^${name}(\\s?，\\d+ 个讲解等你评价)?$`);
export const user = (page, name) => who(page).getByRole('button', { name: named(name) });
export const tab = (page, name) => panel(page).getByRole('tab', { name, exact: true });
export const viewKid = (page, name) =>
  panel(page).getByRole('group', { name: '看哪个孩子' }).getByRole('button', { name: named(name) }).click();
export const button = (scope, name) => scope.getByRole('button', { name, exact: true });

export async function typePin(page, pin) {
  // 上一组算完才收下一组
  await dialog(page).getByRole('status', { name: '已输入 0 位' }).waitFor();
  for (const digit of pin) await button(dialog(page), digit).click();
}

/** 孩子打开先看到今天的路线，从这里去星图 */
export async function toMap(page) {
  await button(page, '看星图').click();
  await panel(page).waitFor();
}
/** 换成这个孩子，看星图 */
export async function asKid(page, name) {
  await user(page, name).click();
  await toMap(page);
}

/** 进家长模式，到“待办” */
export async function enterParent(page, pin = PIN) {
  await user(page, '家长').click();
  await typePin(page, pin);
  await tab(page, '待办').click();
}

export async function fillKid(page, name, grade) {
  await dialog(page).getByLabel('昵称（最多 8 个字）').fill(name);
  await dialog(page).getByLabel('年级').selectOption(String(grade));
  await button(dialog(page), '下一步：学到哪了').click();
  await dialog(page).getByRole('heading', { name: `${name}的数学学到哪了` }).waitFor();
}

export async function saveLearned(page, ticks = []) {
  for (const title of ticks) await dialog(page).getByLabel(title, { exact: true }).check();
  await button(dialog(page), '存好').click();
  await dialog(page).waitFor({ state: 'detached' });
}

/** 第一次使用：设密码、添加孩子、勾学到哪了 */
export async function firstRun(page, { name, grade, ticks }) {
  await button(page, '添加孩子').click();
  await typePin(page, PIN);
  await dialog(page).getByRole('heading', { name: '再输一次' }).waitFor();
  await typePin(page, PIN);
  await fillKid(page, name, grade);
  await saveLearned(page, ticks);
  await toMap(page);
}

export const SYNC_CODE = 'abcDEF123456';
/** 填同步码连上：家里的第一台设备 */
export async function giveCode(page, code = SYNC_CODE, action = '连上') {
  await dialog(page).getByLabel('同步码（Cloudflare 后台的 SYNC_CODE）').fill(code);
  await button(dialog(page), action).click();
}
export async function linked(page) {
  await dialog(page).getByText('连上了').waitFor();
  await button(dialog(page), '好的').click();
}
/** 新设备用家长密码连上；host 是已经连着的那台，正开着家长的设置 */
export async function joinHome(page, host, pin = PIN) {
  await button(panel(host), '连新设备').click();
  await panel(host).getByText('现在可以连新设备了').waitFor();
  await button(page, '输家长密码').click();
  await dialog(page).getByText('在这里输 4 位家长密码').waitFor();
  await typePin(page, pin);
  await linked(page);
}
/** 切回来就会同步，不用等 30 秒 */
export const comeBack = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

const squeeze = (text) => text.replace(/\s+/g, '');
const content = (name) => JSON.parse(readFileSync(new URL(`../../packages/content/${name}.json`, import.meta.url), 'utf8'));
const GIVEN = new Map(['questions', 'more', 'science/questions'].flatMap((name) => Object.values(content(name)).flat()).map(({ prompt, answer }) => [squeeze(prompt), answer]));
const VARIED = Object.values(content('varied')).filter(({ cases }) => !cases).map((made) => ({ ...made, prompt: squeeze(made.prompt) }));

/** 正确答案：自带的题查得到，换了数的照它的写法算，模板出的从题干算（只认两个数的算式） */
export async function answerText(page) {
  const prompt = await dialog(page).locator('.question').innerText();
  const given = GIVEN.get(squeeze(prompt));
  if (given !== undefined) return given;
  for (const made of VARIED) {
    const right = answerFor(made, squeeze(prompt));
    if (right !== undefined) return right;
  }
  const found = /(\d+)\s*([+−×])\s*(\d+)/.exec(prompt);
  if (!found) throw new Error(`题干不是算式，测试算不出答案：${prompt}`);
  const [, a, op, b] = found;
  return String({ '+': Number(a) + Number(b), '−': a - b, '×': a * b }[op]);
}

/** 答当前这一题，选的和自己填的都行。right 为 false 时故意答错，返回正确答案 */
export async function answer(page, right = true) {
  const correct = await answerText(page);
  const done = button(dialog(page), '填好了');
  if (await done.count()) {
    for (const digit of right ? correct : String(Number(correct) + 1)) await button(dialog(page), digit).click();
    await done.click();
    return correct;
  }
  const options = dialog(page).getByRole('group', { name: '选项' }).getByRole('button');
  const texts = await options.allInnerTexts();
  const index = texts.findIndex((text) => (text.trim() === correct) === right);
  if (index < 0) throw new Error(`选项里找不到要选的：${texts.join('、')}，正确答案 ${correct}`);
  await options.nth(index).click();
  return correct;
}

export const nextButton = (page) => dialog(page).getByRole('button', { name: /^(下一题|看结果|再来一道同类的)$/ });
/** 卡片底部的做题按钮，四种状态的说法不一样 */
export const quizButton = (page) =>
  panel(page).getByRole('button', { name: /^(我学会了，来点亮|做题，点亮它|做题，重新点亮|再练一次)$/ });
/** 打开知识卡片。用键盘：星星在画面外也打得开 */
export async function openCard(page, id) {
  await page.locator(`[data-node="${id}"]`).focus();
  await page.keyboard.press('Enter');
  await panel(page).locator('.node-card').waitFor();
}
/** 星图飞到地方、停下来了 */
export async function landed(page) {
  // 点了以后过一两帧才起飞
  await page.evaluate(() => new Promise((done) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(done)), 30)));
  await page.waitForFunction(() => !document.querySelector('.star-map[data-flying]'));
}
/** 按名字打开知识卡片 */
export async function openTitled(page, title) {
  // 长名字在星图上折成两行，按读屏名字找
  const node = await page.locator('.star-map .nd').evaluateAll((all, title) => all.find((one) => one.getAttribute('aria-label').startsWith(`${title}，`))?.dataset.node, title);
  if (!node) throw new Error(`星图上没有 ${title}`);
  await openCard(page, node);
  await panel(page).getByRole('heading', { name: title, exact: true }).first().waitFor();
}
/** 知识卡片分几步，换到其中一步：学、做、练、讲、补 */
export const step = (page, name) => panel(page).getByRole('tab', { name: new RegExp(`^${name}`) });
export async function startQuiz(page) {
  await step(page, '练').click();
  await quizButton(page).click();
}
export const backToMap = (page) => button(dialog(page), '回星图看看');

/** 这一题做错，补的那道也做错，停在补题的结果上 */
export async function missTwice(page) {
  await answer(page, false);
  await button(dialog(page), '再来一道同类的').click();
  await answer(page, false);
}

/** 答完全部题并看结果；wrong 是要故意答错的题号，补的那道也答错 */
export async function finishQuiz(page, wrong = []) {
  for (let i = 0; i < 3; i++) {
    if (wrong.includes(i)) await missTwice(page);
    else await answer(page);
    await nextButton(page).click();
  }
}
