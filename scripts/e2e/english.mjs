// 英语：换到英语，单词卡点了就读；“做”是听读拼，盖住自己拼、自己排；听、选、拼、排的题都能做，做对了点亮；
// 拼错了记进错题，下次先考；家长在编辑页写几个单词，就能出题
import { readFileSync } from 'node:fs';
import { appServer, backToMap, button, dialog, enterParent, firstRun, nextButton, openTitled, panel, prepare, startQuiz, step, tab } from './app-lib.mjs';
import { chromium, inspect, report } from './lib.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../packages/content/english/${name}.json`, import.meta.url), 'utf8'));
const nodes = json('nodes');
const questions = json('questions');
const spoken = (page) => page.evaluate(() => window.spoken);
const plain = (text) => text.replace(/\s+/g, '');

/** 几页同时做题 */
const PAGES = 4;

/** 正确答案：听的看刚才读了什么，别的看题干。只在这个知识点里找，同一个词在别处的中文可能不一样 */
async function rightAnswer(page, { id, words = [], sentences = [] }) {
  const [given, all] = [questions[id], [...words, ...sentences]];
  const prompt = (await dialog(page).locator('.question').innerText()).trim();
  const heard = (await spoken(page)).at(-1);
  if (prompt === '听一听，选出这句话的意思。') return all.find(({ en }) => en === heard).zh;
  const own = given.filter((one) => plain(one.prompt) === plain(prompt)).find(({ say }) => say === undefined || say === heard);
  if (own) return own.answer;
  if (prompt === '听一听，选出听到的单词。') return heard;
  const asked = /^“(.+)”是什么意思？$/.exec(prompt)?.[1];
  if (asked) return all.find(({ en }) => en === asked).zh;
  const zh = /^“(.+)”用英语怎么说？$/.exec(prompt)?.[1] ?? /^(?:把单词补完整|拼出这个单词|连词成句)：(.+)$/.exec(prompt)?.[1];
  const found = all.find((one) => one.zh === zh);
  if (!found) throw new Error(`测试算不出答案：${prompt}`);
  return found.en;
}

/** 答当前这一题，返回是哪一种。right 为 false 时故意答错 */
async function solve(page, node, right = true) {
  const answer = await rightAnswer(page, node);
  const box = dialog(page);
  if (await box.locator('.letters').count()) {
    const cells = await box.locator('.letters > *').evaluateAll((list) => list.map((one) => one.tagName === 'BUTTON'));
    for (const [i, blank] of cells.entries()) if (blank) await button(box, right ? answer[i].toLowerCase() : 'q').click();
    if (cells[0] && right && answer[0] !== answer[0].toLowerCase()) {
      const first = (await box.locator('.letters button').first().innerText()).trim();
      if (first !== answer[0]) throw new Error(`${answer} 的第一个字母应该自动大写，现在是 ${first}`);
    }
    await button(box, '拼好了').click();
    return 'spell';
  }
  if (await box.locator('.tiles-box').count()) {
    const words = answer.replace(/[.?!]+$/, '').split(' ');
    for (const word of right ? words : words.toReversed()) await box.locator('.tiles-box button:enabled').getByText(word, { exact: true }).first().click();
    await button(box, '排好了').click();
    return 'order';
  }
  const options = box.getByRole('group', { name: '选项' }).getByRole('button');
  const texts = (await options.allInnerTexts()).map((text) => text.trim());
  const at = texts.findIndex((text) => (text === answer) === right);
  if (at < 0) throw new Error(`选项里没有 ${answer}：${texts.join('、')}`);
  await options.nth(at).click();
  return 'pick';
}

/** 做完一组，每一题都查一遍排版；返回用到了哪几种答题方式 */
async function finish(page, node, add) {
  const ways = new Set();
  await dialog(page).locator('.question').waitFor();
  for (;;) {
    for (const problem of await page.evaluate(inspect)) add(`${await dialog(page).locator('.question').innerText()}：${problem}`);
    ways.add(await solve(page, node));
    const last = (await nextButton(page).innerText()) === '看结果';
    await nextButton(page).click();
    if (last) break;
  }
  return ways;
}

/** 打开应用，建一个五年级的孩子，换到英语 */
async function openEnglish(browser, base, add) {
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
  await prepare(page, add);
  await page.goto(base);
  await firstRun(page, { name: '小试', grade: 5, ticks: [] });
  await page.locator('.subject-toggle').click();
  await page.getByRole('menuitemradio', { name: /^英语/ }).click();
  await page.locator('[data-node="eng-5a-u1-friends"]').waitFor();
  return page;
}

/** 这几颗都能做完、点亮；返回用到了哪几种答题方式 */
async function light(page, list, add) {
  const ways = new Set();
  for (const node of list) {
    if (await button(panel(page), '返回').count()) await button(panel(page), '返回').click();
    await openTitled(page, node.title);
    for (const problem of await page.evaluate(inspect)) add(`${node.title}：${problem}`);
    await startQuiz(page);
    for (const way of await finish(page, node, add)) ways.add(way);
    await backToMap(page).click();
    if (!(await page.locator(`[data-node="${node.id}"]`).getAttribute('class')).includes('lit')) add(`${node.title} 做对了应该点亮`);
  }
  return ways;
}

await report('英语检查', async (add) => {
  const app = await appServer('english');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const page = await openEnglish(browser, app.base, add);
    expect((await page.locator('.star-map .nd').count()) === nodes.length, '英语星图上的知识点数目不对');

    // 学：单词卡点了就读英语
    await openTitled(page, '朋友的样子');
    expect((await panel(page).locator('.words li').count()) === 8, '应该有 8 张单词卡');
    await panel(page).locator('.words button').getByText('clever', { exact: true }).click();
    expect((await spoken(page)).at(-1) === 'clever', '点单词卡应该读这个词');
    for (const problem of await page.evaluate(inspect)) add(`英语卡片：${problem}`);

    // 做：先看，再盖住自己拼；拼错了看得到正确的，再试一次
    await step(page, '做').click();
    await button(panel(page), '开始听读拼').click();
    const words = nodes[0].words;
    for (const [i, { en, spell }] of words.entries()) {
      await dialog(page).getByText(`第 ${i + 1} 个，共 8 个`).waitFor();
      expect((await spoken(page)).at(-1) === en, `换到 ${en} 应该读出来`);
      if (spell) {
        await button(dialog(page), '盖住它，自己拼').click();
        expect((await dialog(page).getByText(en, { exact: true }).count()) === 0, `拼 ${en} 的时候不应该看得到它`);
        if (en === 'lovely') {
          await page.keyboard.type('lovily');
          await page.keyboard.press('Enter');
          await dialog(page).getByText('再看一眼').waitFor();
          await button(dialog(page), '再试一次').click();
        }
        await page.keyboard.type(en.replace('-', ''));
        await page.keyboard.press('Enter');
        await dialog(page).getByText('对了！').waitFor();
      }
      await button(dialog(page), i === 7 ? '练完了' : '下一个').click();
    }
    await dialog(page).getByText('8 个都过了一遍！').waitFor();

    // 练：做完接着做题，做对点亮
    await button(dialog(page), '去做题').click();
    const ways = await finish(page, nodes[0], add);
    expect(ways.has('spell') && ways.has('pick'), `单词应该又要认又要拼：${[...ways].join('、')}`);
    await backToMap(page).click();
    expect((await page.locator('[data-node="eng-5a-u1-friends"]').getAttribute('class')).includes('lit'), '做对了应该点亮');

    // 别的也都能做完：分给几页同时做
    const rest = nodes.slice(1);
    const used = await Promise.all(
      Array.from({ length: PAGES }, async (_, i) => {
        const other = await openEnglish(browser, app.base, add);
        const seen = await light(other, rest.filter((_, at) => at % PAGES === i), add);
        await other.context().close();
        return [...seen];
      }),
    );
    expect(used.flat().includes('order'), '句子应该要排');

    // 拼错了：告诉正确的，换一种问法再考；记进错题，写明拼成了什么
    await button(panel(page), '返回').click();
    const sounds = nodes.find(({ title }) => title === 'ai 和 ay 的发音');
    await openTitled(page, sounds.title);
    await startQuiz(page);
    while ((await dialog(page).locator('.letters').count()) === 0) {
      await solve(page, sounds);
      if ((await nextButton(page).innerText()) === '看结果') throw new Error('一整组都没有拼写题');
      await nextButton(page).click();
    }
    const missed = await rightAnswer(page, sounds);
    await solve(page, sounds, false);
    await dialog(page).getByText(missed).first().waitFor();
    await button(dialog(page), '再来一道同类的').click();
    expect((await rightAnswer(page, sounds)) === missed, `拼错 ${missed}，应该再考它一次`);
    await solve(page, sounds, false);
    await nextButton(page).click();
    await button(dialog(page), '关闭').click();
    await step(page, '补').click();
    await panel(page).getByText(missed).first().waitFor();

    // 家长：编辑页写几个单词和句子，存得下，写错了说哪一行
    await enterParent(page);
    await tab(page, '设置').click();
    await panel(page).getByRole('group', { name: '英语发音' }).getByText('英音').click();
    await tab(page, '内容').click();
    await button(panel(page), '新建知识点').click();
    await dialog(page).getByLabel(/^名字/).fill('动物');
    await dialog(page).getByLabel(/^单词/).fill('*cat 猫\ndog');
    await button(dialog(page), '存好').click();
    await dialog(page).getByText('单词第 2 行要先写英文，再写中文').waitFor();
    await dialog(page).getByLabel(/^单词/).fill('*cat 猫\n*dog 狗\nduck 鸭子\npanda 熊猫');
    await dialog(page).getByLabel(/^句子/).fill('It is a cat. 它是一只猫。');
    for (const problem of await page.evaluate(inspect)) add(`编辑英语知识点：${problem}`);
    await button(dialog(page), '存好').click();
    await dialog(page).getByRole('heading', { name: /动物/ }).waitFor();
  } finally {
    await browser?.close();
    await app.remove();
  }
});
