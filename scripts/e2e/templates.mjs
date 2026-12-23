// 家长自己做模板的完整流程：四类各做一个、用到知识点、改、复制、删除，在页面里填表，孩子能做出来的题
import { chromium, report } from './lib.mjs';
import { appServer, button, dialog, enterParent, failWrites, firstRun, nextButton, panel, prepare, quizButton, recordCount, tab, user } from './app-lib.mjs';

const heading = (page, name) => dialog(page).getByRole('heading', { name, exact: true }).waitFor();
const field = (page, name) => dialog(page).getByLabel(name, { exact: true });
const samples = (page) => dialog(page).locator('.samples > li').allInnerTexts();
const layer = (page, name) => panel(page).getByRole('group', { name: '管理什么' }).getByRole('button', { name: new RegExp(`^${name}`) });
const cell = (page, row, name) => dialog(page).getByLabel(`第 ${row} 行：${name}`, { exact: true });
/** 把几行几列的文字粘贴到一格里 */
const paste = (target, text) =>
  target.evaluate((input, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);

/** example 不写就用这一类的第一个例子 */
async function start(page, kind, name, example = '') {
  await button(panel(page), '新建模板').click();
  await dialog(page).locator('.kinds section').filter({ has: page.getByRole('heading', { name: kind, exact: true }) }).getByRole('button').filter({ hasText: example }).first().click();
  await heading(page, `新建模板 · ${kind}`);
  await field(page, '模板名字（最多 16 个字）').fill(name);
}
const store = (page) => button(dialog(page), '存好').click();
const choose = (page, group, name) => button(dialog(page).getByRole('group', { name: group, exact: true }), name).click();
/** 存好模板，用它新建一个知识点 */
async function storeAndUse(page, title) {
  await store(page);
  await dialog(page).getByRole('heading', { name: /^用模板/ }).waitFor();
  await field(page, '名字（最多 16 个字）').fill(title);
  await store(page);
  await dialog(page).getByText('已经用到').waitFor();
  await button(dialog(page), '关闭').first().click();
}
/** 在星图上打开知识点，开始做题。星图缩得小时，第一次点是放大 */
async function startQuiz(page, title) {
  const star = page.locator('.star-map .nd').filter({ hasText: title }).locator('.core');
  const card = panel(page).getByRole('heading', { name: title, exact: true });
  await star.click();
  await card.waitFor({ timeout: 1500 }).catch(() => star.click());
  await card.waitFor();
  await quizButton(page).click();
  await dialog(page).locator('.question').waitFor();
}
const blank = (page, at = 0) => dialog(page).locator('.blanks button').nth(at);
const keys = async (page, text) => {
  for (const key of text) await button(dialog(page), key === '−' ? '负号' : key).click();
};
const common = (a, b) => (b ? common(b, a % b) : a);

async function run(page, app, expect, add) {
  await page.goto(app.base);
  await firstRun(page, { name: '小宝', grade: 1, ticks: [] });
  await enterParent(page);
  await tab(page, '内容').click();
  await layer(page, '模板').click();

  // 数字类：加一个会变的数，下面就多一行范围，边写边看得到题；没写好存不了
  await start(page, '数字', '');
  await field(page, '题目').fill('');
  for (const text of [null, ' + ', null, ' + ', null]) {
    if (text === null) await button(dialog(page), '加一个会变的数').click();
    else await field(page, '题目').pressSequentially(text);
  }
  expect(await field(page, '题目').inputValue() === '[a] + [b] + [c]', `插入会变的数不对：${await field(page, '题目').inputValue()}`);
  await field(page, '答案怎么写').fill('[a+b+c]');
  await field(page, '[c]：从').fill('');
  await store(page);
  await dialog(page).locator('.sheet-foot').getByText('给模板起个名字吧').waitFor();
  await field(page, '模板名字（最多 16 个字）').fill('三个数相加');
  await dialog(page).locator('.sheet-foot').getByText('给 [c] 填上从几到几').waitFor();
  await field(page, '[c]：从').fill('1');
  await field(page, '[c]：到').fill('3');
  for (const text of await samples(page)) {
    const [a, b, c, right] = text.match(/\d+/g).map(Number);
    expect(a + b + c === right && c <= 3 && a + b > 10, `数字类模板出的题不对：${text}`);
  }
  const count = await recordCount(page);
  await failWrites(page, true);
  await store(page);
  await dialog(page).getByText('没有存成功').waitFor();
  await failWrites(page, false);
  expect(await recordCount(page) === count, '存失败时不应该留下记录');
  await store(page);

  // 存好接着用到知识点上：两个已有的，这里换自己的范围
  await heading(page, '用模板 · 三个数相加');
  await button(dialog(page), '已有的知识点').click();
  await store(page);
  await dialog(page).getByText('先选一个知识点').waitFor();
  for (const label of ['9加几', '10以内的加减法']) await field(page, '选知识点，可以选几个').selectOption({ label });
  await field(page, '[a]：从').fill('9');
  await field(page, '[a]：到').fill('9');
  await store(page);
  await dialog(page).getByText('已经用到').waitFor();

  // 接着用它新建一个知识点，去看题目：范围没改的跟着模板走
  await button(dialog(page), '新建知识点').click();
  await field(page, '名字（最多 16 个字）').fill('9加几');
  await store(page);
  await dialog(page).getByText('已经有叫这个名字的了').waitFor();
  await field(page, '名字（最多 16 个字）').fill('连加');
  await store(page);
  await button(dialog(page), '看它的题目').click();
  await heading(page, '题目 · 连加');
  await dialog(page).getByText('模板出的题（1）').waitFor();
  expect((await samples(page)).length === 5, '用模板新建的知识点应该马上有题');
  await button(dialog(page), '关闭').click();
  await layer(page, '模板（1）').waitFor();
  await panel(page).getByText('用在 3 个知识点').waitFor();

  // 公式类：改了公式，每个量自动列出来；填过的范围还在
  await start(page, '公式', '总价');
  await field(page, '公式').fill('总价 = 单价 × 数量');
  await field(page, '“总价”的单位').fill('元');
  await field(page, '单价：从').fill('3');
  await field(page, '单价：到').fill('5');
  await field(page, '单价：单位').fill('元');
  await field(page, '公式').fill('总价 = 单价 × 数量 + 运费');
  await field(page, '运费：从').waitFor();
  expect(await field(page, '单价：到').inputValue() === '5', '改公式时，还在的量范围应该留着');
  await field(page, '公式').fill('总价 = 单价 ×');
  await dialog(page).locator('aside .note').waitFor();
  await field(page, '公式').fill('总价 = 单价 × 数量');
  await dialog(page).getByText('求总价、求单价、求数量').waitFor();
  for (const text of await samples(page)) expect(/元/.test(text), `公式类模板出的题没带单位：${text}`);
  await store(page);
  await heading(page, '用模板 · 总价');
  await button(dialog(page), '关闭').first().click();

  // 图形类：换一种图，图上的数跟着题目变
  await start(page, '图形', '认钟面');
  await button(dialog(page), '换一种图').click();
  await dialog(page).locator('.figure-list button').filter({ hasText: '钟面' }).click();
  expect(await field(page, '几时').inputValue() === 'a', '换图以后，会变的数应该还用着');
  await field(page, '几分').selectOption({ label: '不变' });
  await field(page, '题目').fill('钟面上是几时？');
  await field(page, '答案怎么写').fill('[a]时');
  await field(page, '错误答案 1').fill('');
  await field(page, '还要满足的条件（可以不写）').fill('');
  await field(page, '[a]：从').fill('1');
  await field(page, '[a]：到').fill('12');
  expect(await dialog(page).locator('.samples svg').count() === 4, '图形类模板的每道题都应该有图');
  expect(await field(page, '[b]：从').count() === 0, '题目和图上都不用的数不应该还列着');
  await store(page);
  await heading(page, '用模板 · 认钟面');
  await field(page, '名字（最多 16 个字）').fill('看钟面');
  await store(page);
  await dialog(page).getByText('已经用到').waitFor();
  await button(dialog(page), '关闭').first().click();

  // 对照类：从表格里整块粘贴；没存就关要问
  await start(page, '对照', '量词');
  await dialog(page).getByLabel('删掉第 1 行').click();
  await paste(cell(page, 1, '左'), '马\t匹\n牛\t头\n鱼\t条\n鸟\t只\n');
  expect(await cell(page, 4, '右').inputValue() === '只', '粘贴的几行几列应该分到各格');
  await field(page, '看左边选右边，问题里用 [左]').fill('一（ ）[左]');
  expect((await samples(page)).every((text) => /一（\s）[马牛鱼鸟]/.test(text)), `对照类模板应该按表出题：${(await samples(page)).join('；')}`);
  await button(dialog(page), '关闭').click();
  await dialog(page).getByText('刚写的还没存').waitFor();
  await button(dialog(page), '接着写').click();
  await store(page);
  await heading(page, '用模板 · 量词');
  await button(dialog(page), '关闭').first().click();
  await layer(page, '模板（4）').waitFor();

  // 改模板：没单独改过范围的跟着变
  await button(panel(page), '改模板：三个数相加').click();
  await dialog(page).getByText('有 3 个知识点在用').waitFor();
  await field(page, '题目').fill('[a]、[b]、[c] 的和是多少？');
  await store(page);
  await dialog(page).waitFor({ state: 'detached' });
  await panel(page).getByText('的和是多少？').waitFor();
  // 复制一个，名字要重新起
  await button(panel(page), '复制模板：总价').click();
  expect(await field(page, '模板名字（最多 16 个字）').inputValue() === '', '复制的模板应该重新起名字');
  await field(page, '模板名字（最多 16 个字）').fill('总价二');
  await store(page);
  await heading(page, '用模板 · 总价二');
  await button(dialog(page), '关闭').first().click();
  // 自带的也能直接用
  await panel(page).getByText('自带的模板').click();
  await button(panel(page), '用到知识点：整数计算').click();
  await heading(page, '用模板 · 整数计算');
  await button(dialog(page), '关闭').first().click();

  // 在页面里一次加很多个：重名的当行说清楚，改好才能存；能撤销
  await layer(page, '知识点').click();
  const total = await panel(page).locator('.book-list li').count();
  await button(panel(page), '一次加很多个').click();
  await field(page, '哪一册').selectOption({ label: '二年级下册' });
  await paste(cell(page, 1, '名字'), '有余数的除法\n9加几\n万以内数的认识');
  await field(page, '按顺序学：每一个都要先会上一个').check();
  await cell(page, 3, '一句话说明（可以不写）').fill('四位数');
  await dialog(page).getByText('已经有叫这个名字的了').waitFor();
  await store(page);
  await dialog(page).getByText('有 1 行还要改').waitFor();
  await dialog(page).getByLabel('删掉第 2 行').click();
  await button(dialog(page), '存好这 2 个知识点').click();
  await dialog(page).waitFor({ state: 'detached' });
  await panel(page).getByText('刚才录入了 2 个知识点').waitFor();
  expect(await panel(page).locator('.book-list li').count() === total + 2, '填的两个知识点应该都加上');
  await button(panel(page), '撤销这次录入').click();
  await panel(page).getByText('已经撤销').waitFor();
  expect(await panel(page).locator('.book-list li').count() === total, '撤销后应该和录入前一样');

  // 知识点里：没有合适的就新建一个模板，存好直接用上；一次写很多道题
  const row = panel(page).locator('.book-list li').filter({ has: page.getByRole('button', { name: '连加', exact: true }) });
  await button(row, '题目：连加').click();
  await button(dialog(page), '用一个模板').click();
  await button(dialog(page), '新建一个模板').click();
  await dialog(page).locator('.kinds button').first().click();
  await field(page, '模板名字（最多 16 个字）').fill('就地做的');
  await store(page);
  await dialog(page).getByText('模板出的题（2）').waitFor();
  await dialog(page).getByText('就地做的').waitFor();
  await button(dialog(page), '一次写很多道').click();
  await cell(page, 1, '题目').fill('1 + 2 + 3 = ？');
  await cell(page, 1, '正确答案').fill('6');
  await cell(page, 2, '题目').fill('没有答案');
  await cell(page, 3, '题目').fill('连加从哪边算起？');
  await cell(page, 3, '正确答案').fill('左边');
  await dialog(page).locator('.entry .bad').waitFor();
  await cell(page, 2, '正确答案').fill('5');
  await cell(page, 3, '错误答案 1').fill('右边');
  await button(dialog(page), '存好这 3 道题').click();
  await dialog(page).getByText('自己写的题（3）').waitFor();
  await button(dialog(page), '关闭').click();

  // 四样：分情况、最简分数、负数、自己填。例子点开就能用，也能自己从头设
  await layer(page, '模板（6）').click();
  await start(page, '数字', '大还是小', '比大小');
  for (const text of await samples(page)) {
    const [, a, b, right] = /(\d+) ○ (\d+)[^✓]*✓\s*([<>=])/.exec(text);
    expect(right === (Number(a) > Number(b) ? '>' : a === b ? '=' : '<'), `分情况的答案不对：${text}`);
  }
  await field(page, '第 1 行：答什么').fill('');
  await dialog(page).getByText('第 1 种情况还没写完').waitFor();
  await field(page, '第 1 行：答什么').fill('大于');
  await field(page, '第 2 行：答什么').fill('小于');
  await field(page, '其他时候答什么（空着就不出这样的题）').fill('');
  expect((await samples(page)).every((text) => /✓\s*(大于|小于)/.test(text) && /✗\s*(大于|小于)/.test(text)), '别的情况的答案应该当错误答案');
  await choose(page, '孩子怎么答', '自己填答案');
  await dialog(page).locator('aside').getByText('里没有数，孩子没法自己填').waitFor();
  await choose(page, '孩子怎么答', '从选项里选');
  await store(page);
  await heading(page, '用模板 · 大还是小');
  await button(dialog(page), '关闭').first().click();

  await start(page, '数字', '加分数');
  await field(page, '题目').fill('[a]/[b] + [a]/[b] = ？');
  await field(page, '还要满足的条件（可以不写）').fill('a<b');
  await field(page, '答案怎么写').fill('[a/b+a/b]');
  await dialog(page).getByLabel('得数写成最简分数').check();
  await choose(page, '孩子怎么答', '自己填答案');
  expect(await field(page, '错误答案 1').count() === 0, '自己填时不用写错误答案');
  await field(page, '[a]：从').fill('1');
  await field(page, '[a]：到').fill('1');
  await field(page, '[b]：从').fill('4');
  await field(page, '[b]：到').fill('9');
  expect((await samples(page)).every((text) => text.includes('孩子自己填')), '预览应该写明是孩子自己填');
  await storeAndUse(page, '加分数');

  await start(page, '数字', '减出负数');
  await field(page, '题目').fill('[a] − [b] = ？');
  await field(page, '答案怎么写').fill('[a-b]');
  await field(page, '还要满足的条件（可以不写）').fill('a<b');
  await dialog(page).locator('aside').getByText('可以出现负数').waitFor();
  await field(page, '[a]：从').fill('-3');
  await dialog(page).locator('aside').getByText('[a] 填了负数').waitFor();
  await dialog(page).getByLabel('可以出现负数').check();
  await choose(page, '孩子怎么答', '自己填答案');
  expect((await samples(page)).every((text) => /✓\s*−\d/.test(text)), `得数应该都是负数：${(await samples(page)).join('；')}`);
  await storeAndUse(page, '减出负数');
  await layer(page, '模板（9）').waitFor();

  // 重新打开还在；删掉模板，用到它的知识点不再出它的题
  await page.reload();
  await enterParent(page);
  await tab(page, '内容').click();
  await layer(page, '模板（9）').click();
  await button(panel(page), '删除模板：三个数相加').click();
  await button(panel(page), '再点一次，3 个知识点不再出这种题').click();
  await layer(page, '模板（8）').waitFor();
  await button(panel(page), '改模板：减出负数').click();
  expect(await field(page, '[a]：从').inputValue() === '-3' && (await dialog(page).getByLabel('可以出现负数').isChecked()), '模板再打开时，负数的设置应该还在');
  await button(dialog(page), '关闭').click();
  await layer(page, '知识点').click();
  await button(row, '题目：连加').click();
  await dialog(page).getByText('模板出的题（1）').waitFor();
  await button(dialog(page), '关闭').click();

  // 孩子做模板出的题，能点亮
  await user(page, '小宝').click();
  await button(page, '全图').click();
  await page.locator('.star-map .nd').filter({ hasText: '看钟面' }).locator('.core').click();
  await panel(page).getByRole('heading', { name: '看钟面' }).waitFor();
  await quizButton(page).click();
  for (let i = 0; i < 3; i++) {
    // 短针画成细长的三角形，第一个点是尖端，从方向算出几时
    const hour = await dialog(page).locator('.figure path').nth(1).evaluate((path) => {
      const [x, y] = path.getAttribute('d').match(/-?[\d.]+/g).map(Number);
      return Math.round((Math.atan2(x - 80, 80 - y) / (2 * Math.PI)) * 12 + 12) % 12 || 12;
    });
    await dialog(page).getByRole('group', { name: '选项' }).getByRole('button', { name: `${hour}时`, exact: true }).click();
    await nextButton(page).click();
  }
  await dialog(page).getByRole('heading', { name: /亮起来了/ }).waitFor();
  await button(dialog(page), '回星图看看').click();

  // 自己填分数：没约分的先提醒，不算错；约好了才算对
  await startQuiz(page, '加分数');
  expect(await dialog(page).getByRole('group', { name: '选项' }).count() === 0, '自己填时不应该有选项');
  expect(await button(dialog(page), '小数点').count() === 0 && (await button(dialog(page), '负号').count()) === 0, '用不到的键不应该出现');
  let nudged = false;
  for (let i = 0; i < 3; i++) {
    const bottom = Number((await dialog(page).locator('.question .fr').first().innerText()).match(/\d+/g)[1]);
    const by = common(2, bottom);
    await keys(page, '2');
    await button(dialog(page), '下一格').click();
    await keys(page, String(bottom));
    await button(dialog(page), '填好了').click();
    if (by > 1) {
      nudged = true;
      await dialog(page).getByText('大小对了，还要约成最简分数').waitFor();
      expect(await nextButton(page).count() === 0, '提醒约分时还不算答完');
      await button(dialog(page), '删掉一个字').click();
      await keys(page, String(bottom / by));
      await blank(page).click();
      await button(dialog(page), '删掉一个字').click();
      await keys(page, String(2 / by));
      await button(dialog(page), '填好了').click();
    }
    await dialog(page).getByText('答对了！').waitFor();
    await nextButton(page).click();
  }
  await dialog(page).getByRole('heading', { name: /亮起来了/ }).waitFor();
  await button(dialog(page), '回星图看看').click();
  if (!nudged) add('这次没碰到要约分的题，没查到约分提醒');

  // 负数：漏了负号算错，说出正确答案；接着键盘也能填
  await startQuiz(page, '减出负数');
  const difference = async () => {
    const [a, b] = (await dialog(page).locator('.question').innerText()).match(/^(−?\d+) − (\d+)/).slice(1).map((text) => Number(text.replace('−', '-')));
    return Math.abs(a - b);
  };
  const missed = await difference();
  await keys(page, String(missed));
  await button(dialog(page), '填好了').click();
  await dialog(page).getByText(`正确答案是 −${missed}`).waitFor();
  await button(dialog(page), '再来一道同类的').click();
  for (let i = 0; i < 3; i++) {
    const right = await difference();
    if (i === 0) {
      await page.keyboard.type(`-${right}`);
      await page.keyboard.press('Enter');
    } else {
      await keys(page, `−${right}`);
      await button(dialog(page), '填好了').click();
    }
    await dialog(page).getByText(/^(答对了！|补对了！)$/).waitFor();
    await nextButton(page).click();
  }
  await dialog(page).getByRole('heading', { name: /亮起来了/ }).waitFor();
  await button(dialog(page), '回星图看看').click();
  await enterParent(page);
  await tab(page, '错题').click();
  await panel(page).getByText(`填了 ${missed}，正确答案是 −${missed}`).waitFor();
}

await report('模板检查', async (add) => {
  const app = await appServer('templates');
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    await prepare(page, add);
    await run(page, app, (ok, what) => ok || add(what), add);
  } finally {
    await browser?.close();
    await app.remove();
  }
});
