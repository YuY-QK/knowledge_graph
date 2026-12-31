// 语文：换到语文，诗句点了就读，字看得到笔顺；“做”是写字和背诗；手写、点字块填空的题都能做，做对了点亮；
// 写反了、笔顺不对说得出来；写错的记进错题，看得到笔顺；词语点了就读，意思和近反义词的题能做；长文一段一段背
import { readFileSync } from 'node:fs';
import { appServer, backToMap, button, dialog, firstRun, nextButton, openTitled, panel, prepare, startQuiz, step } from './app-lib.mjs';
import { chromium, inspect, report } from './lib.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../packages/content/chinese/${name}.json`, import.meta.url), 'utf8'));
const [nodes, questions, hanzi] = ['nodes', 'questions', 'hanzi'].map(json);
const plain = (text) => text.replace(/\s+/g, '');
const letters = (text) => [...text].filter((char) => /\p{L}/u.test(char));
const spoken = (page) => page.evaluate(() => window.spoken);
/** 背诵的题一定要碰到的几种 */
const WAYS = ['line', 'gap', 'pick', 'order'];
const byId = (id) => nodes.find((node) => node.id === id);
const WRITE = byId('chi-5a-u4-l11-zi');
const WORDS = byId('chi-5a-u1-ci');
/** 两首诗，一篇分几段的长文 */
const RECITE = ['chi-5a-u4-shi-er', 'chi-5a-u8-gu-ren', 'chi-5a-u7-yu-ge-zi'].map(byId);
const SIZES = [[1180, 820], [820, 1180], [390, 844]];

/** 照标准的笔画写第 from 到 to 笔；back 是反着写 */
async function draw(page, char, from = 0, to = hanzi[char].medians.length, back = false) {
  const board = dialog(page).locator('.hanzi');
  // 弹层滑进来时格子还在动，等它停下
  await board.evaluate((node) => Promise.all(node.closest('dialog').getAnimations().map((one) => one.finished)));
  await board.scrollIntoViewIfNeeded();
  for (const line of hanzi[char].medians.slice(from, to)) {
    const box = await board.boundingBox();
    const points = line.map(([x, y]) => [box.x + (x / 1024) * box.width, box.y + ((900 - y) / 1024) * box.height]);
    if (back) points.reverse();
    await page.mouse.move(...points[0]);
    await page.mouse.down();
    for (const point of points.slice(1)) await page.mouse.move(...point, { steps: 2 });
    await page.mouse.up();
  }
}

/** 一个个点字块，填进空里 */
async function fill(page, pieces) {
  for (const piece of pieces) await dialog(page).locator('.tiles-box button:not(.used)').getByText(piece, { exact: true }).first().click();
  await button(dialog(page), '填好了').click();
}

/** 答当前这一题，返回是哪一种。right 为 false 时故意答错 */
async function solve(page, { id, chars = [], phrases = [], recite }, right = true) {
  const box = dialog(page);
  const prompt = plain(await box.locator('.question').innerText());
  const char = chars.find(({ char, pinyin, word }) => prompt.endsWith(`：${word.replace(char, `（${pinyin}）`)}`))?.char;
  if (prompt.startsWith('看拼音')) {
    await box.locator('.hanzi').waitFor();
    if (right) await draw(page, char);
    else await button(box, '不会写，看笔顺').click();
    return 'write';
  }
  const lines = recite?.lines ?? [];
  if (await box.locator('.cloze').count()) {
    if (prompt.includes('排好顺序')) {
      // 题干只说是哪一段，排的是哪几句看字块
      const tiles = await box.locator('.tiles-box button').allInnerTexts();
      const texts = lines.map(({ text }) => text).filter((text) => tiles.includes(text));
      await fill(page, right ? texts : texts.toReversed());
      return 'order';
    }
    const bare = (text) => text.slice(0, -1);
    const next = lines.findIndex(({ text }) => prompt === `“${bare(text)}”的下一句是什么？`);
    const before = lines.findIndex(({ text }) => prompt === `“${bare(text)}”的上一句是什么？`);
    // 空里的标点照样显示；整句都挖空的不止一句，再看字块
    const tiles = await box.locator('.tiles-box button').allInnerTexts();
    const shown = plain(await box.locator('.letters').innerText());
    const line = next >= 0 ? lines[next + 1] : before >= 0 ? lines[before - 1] : lines.find(({ text, gap }) => gap && text.replace(gap, gap.replace(/\p{L}/gu, '')) === shown && letters(gap).every((char) => tiles.includes(char)));
    const need = letters(next >= 0 || before >= 0 ? line.text : line.gap);
    await fill(page, right ? need : need.toReversed());
    return next >= 0 || before >= 0 ? 'line' : 'gap';
  }
  const asked = /^“(.+)”是什么意思？$/.exec(prompt)?.[1];
  const phrase = phrases.find(({ text, means }) => prompt.startsWith(`“${text}”`) || prompt.includes(`“${plain(means)}”`));
  const word = phrase && (prompt.endsWith('近义词是哪个？') ? phrase.near : prompt.endsWith('反义词是哪个？') ? phrase.against : prompt.endsWith('是什么意思？') ? phrase.means : phrase.text);
  const answer = char ?? questions[id]?.find((one) => plain(one.prompt) === prompt)?.answer ?? word ?? lines.find(({ text }) => text.slice(0, -1) === asked)?.means;
  const options = box.getByRole('group', { name: '选项' }).getByRole('button');
  const at = (await options.allInnerTexts()).findIndex((text) => (text.trim() === answer) === right);
  if (at < 0) throw new Error(`选项里没有答案：${prompt}`);
  await options.nth(at).click();
  return 'pick';
}

/** 做完一组，每一题都查一遍排版；返回用到了哪几种答题方式 */
async function finish(page, node, add) {
  const ways = [];
  await dialog(page).locator('.question').waitFor();
  for (;;) {
    for (const problem of await page.evaluate(inspect)) add(`${await dialog(page).locator('.question').innerText()}：${problem}`);
    ways.push(await solve(page, node));
    const last = (await nextButton(page).innerText()) === '看结果';
    await nextButton(page).click();
    if (last) return ways;
  }
}

async function openChinese(browser, base, [width, height], add) {
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  await prepare(page, add);
  await page.goto(base);
  await firstRun(page, { name: '小试', grade: 5, ticks: [] });
  await page.locator('.subject-toggle').click();
  await page.getByRole('menuitemradio', { name: /^语文/ }).click();
  await page.locator('[data-node="chi-5a-u4-shi-er"]').waitFor();
  return page;
}

const lit = async (page, { id }) => (await page.locator(`[data-node="${id}"]`).getAttribute('class')).includes('lit');

/** 写字：学、做、练、补 */
async function writing(page, add) {
  const expect = (ok, what) => ok || add(what);
  const node = WRITE;
  await openTitled(page, node.title);
  await panel(page).locator('.char-list button').getByText(node.chars[1].char, { exact: true }).click();
  expect((await spoken(page)).at(-1) === node.chars[1].word, '点一个字应该读它的词');
  await panel(page).getByRole('img', { name: `笔顺，共 ${hanzi[node.chars[1].char].strokes.length} 笔` }).waitFor();
  for (const problem of await page.evaluate(inspect)) add(`生字卡片：${problem}`);

  await step(page, '做').click();
  await button(panel(page), '开始写').click();
  const [{ char, word }] = node.chars;
  const box = dialog(page);
  await box.locator('.hanzi .ghost').first().waitFor();
  expect((await spoken(page)).at(-1) === word, '写字时应该读这个词');
  await draw(page, char, 0, 1, true);
  await box.getByText('方向反了').waitFor();
  await draw(page, char, 1, 2);
  await box.getByText('前面少写了一笔').waitFor();
  await draw(page, char);
  await box.getByText('写对了！').waitFor();
  await button(box, '下一步：看着写').click();
  await draw(page, char);
  await button(box, '下一步：盖住写').click();
  expect((await box.getByText(char, { exact: true }).count()) === 0, '盖住写的时候不应该看得到这个字');
  // 连错三次：标出这一笔；提示过的，写完请他再写一次
  for (let i = 0; i < 3; i++) await draw(page, char, 0, 1, true);
  await box.locator('.hanzi .help').waitFor();
  await draw(page, char);
  await button(box, '再写一次').waitFor();
  await button(box, '下一个').click();
  await box.getByText('第 2 个，共 8 个').waitFor();
  await button(box, '会写了，跳过').click();
  await box.getByText('第 3 个，共 8 个').waitFor();
  await button(box, '关闭').click();

  await startQuiz(page);
  const ways = await finish(page, node, add);
  expect(ways.length === 6 && ways.filter((way) => way === 'write').length >= 4, `一组应该有 6 个字，大多要写：${ways.join('、')}`);
  await backToMap(page).click();
  expect(await lit(page, node), '写对了应该点亮');

  // 不会写：看笔顺，再考一次；记进错题
  await button(panel(page), '返回').click();
  await openTitled(page, node.title);
  await startQuiz(page);
  while (!(await dialog(page).locator('.question').innerText()).startsWith('看拼音')) {
    await solve(page, node);
    await nextButton(page).click();
  }
  await solve(page, node, false);
  await dialog(page).getByRole('img', { name: /^笔顺/ }).waitFor();
  const missed = (await dialog(page).getByText(/^正确答案是/).innerText()).at(-1);
  await button(dialog(page), '再来一道同类的').click();
  await draw(page, missed);
  await dialog(page).getByText('补对了！').waitFor();
  await button(dialog(page), '关闭').click();
}

/** 词语：学、练 */
async function words(page, add) {
  await openTitled(page, WORDS.title);
  await panel(page).locator('.phrases button').first().click();
  if ((await spoken(page)).at(-1) !== WORDS.phrases[0].text) add('点一个词语应该读它');
  for (const problem of await page.evaluate(inspect)) add(`词语卡片：${problem}`);
  await startQuiz(page);
  const ways = await finish(page, WORDS, add);
  if (ways.some((way) => way !== 'pick')) add(`词语的题都是选：${ways.join('、')}`);
  await backToMap(page).click();
  if (!(await lit(page, WORDS))) add('词语做对了应该点亮');
}

/** 背诗文：学、做、练 */
async function reciting(page, node, add, ways) {
  const { title, lines } = node.recite;
  await openTitled(page, node.title);
  await panel(page).locator('.poem button').first().click();
  if ((await spoken(page)).at(-1) !== lines[0].text) add(`《${title}》点一句应该读这一句`);
  for (const problem of await page.evaluate(inspect)) add(`${title}：${problem}`);
  await step(page, '做').click();
  await button(panel(page), '开始背').click();
  const box = dialog(page);
  await button(box, '盖住它，一句一句背').click();
  const starts = lines.flatMap(({ part }, i) => (i && part ? [i] : []));
  for (const [i, { text }] of lines.entries()) {
    if (starts.includes(i)) await button(box, '盖住它，一句一句背').click();
    const need = letters(text);
    if (i === 0) {
      await fill(page, need.toReversed());
      await box.getByText('再看一眼：').waitFor();
      await button(box, '再试一次').click();
    }
    if ((await box.getByText(text, { exact: true }).count()) > 0) add(`背《${title}》第 ${i + 1} 句时不应该看得到它`);
    await fill(page, need);
    await box.getByText('对了！').waitFor();
    for (const problem of await page.evaluate(inspect)) add(`背《${title}》：${problem}`);
    await button(box, i === lines.length - 1 ? '背完了' : starts.includes(i + 1) ? '背下一段' : '下一句').click();
  }
  await button(box, '去做题').click();
  for (const way of await finish(page, node, add)) ways.add(way);
  await backToMap(page).click();
  if (!(await lit(page, node))) add(`《${title}》做对了应该点亮`);
  // 出哪种题是随机的：多做几组，直到都碰到
  for (let i = 0; i < 12 && !WAYS.every((way) => ways.has(way)); i++) {
    await startQuiz(page);
    for (const way of await finish(page, node, add)) ways.add(way);
    await backToMap(page).click();
  }
}

await report('语文检查', async (add) => {
  const app = await appServer('chinese');
  let browser;
  try {
    browser = await chromium.launch();
    const ways = new Set();
    // 每种尺寸写一遍字，做一组词语，背一篇
    await Promise.all(SIZES.flatMap((size, i) => {
      const name = (problem) => add(`${size.join('x')} ${problem}`);
      return [
        openChinese(browser, app.base, size, name).then((page) => writing(page, name)),
        openChinese(browser, app.base, size, name).then((page) => words(page, name)),
        openChinese(browser, app.base, size, name).then((page) => reciting(page, RECITE[i], name, ways)),
      ];
    }));
    for (const way of WAYS) if (!ways.has(way)) add(`背诗的题里没碰到 ${way}`);
  } finally {
    await browser?.close();
    await app.remove();
  }
});
