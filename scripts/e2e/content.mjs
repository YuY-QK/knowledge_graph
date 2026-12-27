// 家长录入内容的完整流程：下载模板、导入、撤销、新建和编辑、写题、用模板、藏起来，孩子能做新加的题
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, report } from './lib.mjs';
import { appServer, button, dialog, enterParent, failWrites, firstRun, nextButton, openTitled, panel, prepare, startQuiz, recordCount, step, tab, user } from './app-lib.mjs';
import { NODE_COLUMNS, QUESTION_COLUMNS } from '../../apps/web/src/usecases/content/template.ts';
import { readWorkbook, writeWorkbook } from '../../apps/web/src/usecases/content/xlsx.ts';

const sheet = (name, columns, rows) => ({
  name,
  columns: Object.values(columns).map((title) => ({ title, width: 12 })),
  rows: rows.map((row) => Object.keys(columns).map((key) => row[key] ?? '')),
});
const download = async (page, click) => {
  const [file] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: file.suggestedFilename(), path: await file.path() };
};
/** 收在最下面的 Excel 导入导出 */
const excel = (page) => panel(page).getByText('用 Excel 表格导入、导出');
const titles = (page) => panel(page).locator('.book-list li > button').allInnerTexts();

async function run(page, app, expect) {
  const upload = (name, sheets) => {
    const path = join(app.temp, name);
    writeFileSync(path, sheets === null ? '随便写的' : writeWorkbook(sheets));
    return dialog(page).locator('input[type="file"]').setInputFiles(path);
  };
  const row = (title) => panel(page).locator('.book-list li').filter({ has: page.getByRole('button', { name: title, exact: true }) });

  await page.goto(app.base);
  await firstRun(page, { name: '小宝', grade: 1, ticks: ['6～10各数的认识', '5以内数的分与合'] });
  await enterParent(page);
  await tab(page, '内容').click();
  const before = await titles(page);
  expect(before.length === 297, `内容页应该列出 297 个预置知识点，实际 ${before.length}`);

  // 自带的题：每次换数的给一道样子，不把 [a] 这样的写法露出来
  await button(row('连加和连减'), '题目：连加和连减').click();
  await dialog(page).getByText('自带的题（3）').click();
  const given = await dialog(page).locator('details').innerText();
  expect(given.includes('每次换数') && !/[[\]]/.test(given), `自带的题应该显示换好数的样子：${given.slice(0, 200)}`);
  await button(dialog(page), '关闭').click();

  // 下载模板，直接导回来：例子不会被当成内容
  await excel(page).click();
  await button(panel(page), '导入表格').click();
  const template = await download(page, () => button(dialog(page), '下载模板').click());
  expect(/模板.*\.xlsx$/.test(template.name), `模板文件名不对：${template.name}`);
  expect((await readWorkbook(new Uint8Array(readFileSync(template.path)))).map((one) => one.name).join() === '填写说明,知识点,题目,互动页面', '模板应该有四张表');
  await dialog(page).locator('input[type="file"]').setInputFiles(template.path);
  await dialog(page).getByText('没有能导入的内容').waitFor();
  await button(dialog(page), '关闭').click();
  await button(panel(page), '导入表格').click();
  await upload('坏的.xlsx', null);
  await dialog(page).getByText('这不是 Excel 表格').waitFor();
  expect(await button(dialog(page), '导入').count() === 0, '读不出来的文件不应该能导入');

  // 导入：新加、更新、错的一行，预览说清楚
  const sheets = [
    sheet('知识点', NODE_COLUMNS, [
      { title: '凑十歌', book: '一年级上册', requires: '5以内数的分与合', summary: '两个数合起来是十', keyPoints: '一九一九好朋友' },
      { title: '9加几', book: '一年级上册', summary: '家长改过的说明' },
      { title: '没写册', book: '一年级' },
    ]),
    sheet('题目', QUESTION_COLUMNS, [
      { node: '凑十歌', prompt: '[a] + ? = 10', answer: '[10-a]', vars: 'a=1~9' },
      { node: '凑十歌', prompt: '一九一九是什么？', answer: '好朋友', wrong1: '坏朋友', wrong2: '数字', wrong3: '儿歌' },
      { node: '不存在的', prompt: '1 + 1 = ？', answer: '2' },
    ]),
  ];
  await upload('我的.xlsx', sheets);
  await dialog(page).getByText('我的.xlsx').waitFor();
  const preview = await dialog(page).innerText();
  expect(preview.includes('1 个知识点、2 道题') && preview.includes('更新'), `导入预览的数字不对：${preview.slice(0, 200)}`);
  expect(preview.includes('2 行有问题') && preview.includes('“知识点”第 4 行') && preview.includes('“题目”第 4 行'), `导入预览没说清哪一行有问题：${preview.slice(0, 400)}`);
  const count = await recordCount(page);
  await failWrites(page, 'half');
  await button(dialog(page), '导入').click();
  await dialog(page).getByText('没有存成功').waitFor();
  await failWrites(page, false);
  expect(await recordCount(page) === count, '导入写到一半失败，不应该留下半截');
  await button(dialog(page), '导入').click();
  await dialog(page).getByText('导入好了').waitFor();
  await button(dialog(page), '去看看').click();
  expect((await titles(page)).length === 298, '导入后应该多 1 个知识点');
  expect(await row('9加几').getByText('改过').count() === 1, '改过的预置知识点应该有标记');

  // 撤销，再导入一次；同样的文档再导入没有要改的
  await button(panel(page), '撤销这次录入').click();
  await panel(page).getByText('已经撤销').waitFor();
  expect((await titles(page)).join() === before.join(), '撤销后应该和导入前一样');
  for (const again of [false, true]) {
    await button(panel(page), '导入表格').click();
    await upload('我的.xlsx', sheets);
    if (again) await dialog(page).getByRole('button', { name: '没有要改的' }).waitFor();
    else {
      await button(dialog(page), '导入').click();
      await dialog(page).getByText('导入好了').waitFor();
    }
    await button(dialog(page), '关闭').click();
  }

  // 导出来的表格里有刚加的内容，重新打开还在
  const exported = await download(page, () => button(panel(page), '导出现在的内容').click());
  const [, nodeSheet] = await readWorkbook(new Uint8Array(readFileSync(exported.path)));
  expect(nodeSheet.rows.some((cells) => cells.includes('凑十歌')), '导出的文档里应该有新加的知识点');
  await page.reload();
  await enterParent(page);
  await tab(page, '内容').click();
  await row('凑十歌').waitFor();

  // 新建知识点：名字重复不让存；没存就关要问；存好接着出题
  await button(panel(page), '新建知识点').click();
  const name = dialog(page).getByLabel('名字（最多 16 个字）');
  await name.fill('9加几');
  await button(dialog(page), '存好').click();
  await dialog(page).getByText('已经有').waitFor();
  await name.fill('认识钟表');
  await button(dialog(page), '关闭').click();
  await dialog(page).getByText('刚写的还没存').waitFor();
  await button(dialog(page), '接着写').click();
  await dialog(page).getByLabel('再加一个要先会的').selectOption({ label: '6～10各数的认识' });
  await dialog(page).getByLabel('要点（一行写一条）').fill('短针看时\n长针看分');
  await button(dialog(page), '存好').click();
  await dialog(page).getByRole('heading', { name: '题目 · 认识钟表' }).waitFor();

  // 写题：只写答案，自动配错误选项；写到一半被锁上，再进来还在
  await button(dialog(page), '写一道题').click();
  await dialog(page).getByLabel('题目', { exact: true }).fill('分针指着 6，是 1/2 小时吗？');
  await page.clock.fastForward('05:01');
  await dialog(page).waitFor({ state: 'detached' });
  await enterParent(page);
  await tab(page, '内容').click();
  await button(row('认识钟表'), '题目：认识钟表').click();
  await button(dialog(page), '写一道题').click();
  expect(await dialog(page).getByLabel('题目', { exact: true }).inputValue() === '分针指着 6，是 1/2 小时吗？', '锁上再进来，写到一半的题目应该还在');
  expect(await button(dialog(page), '存好').isDisabled(), '没写答案不应该能存');
  await dialog(page).getByLabel('正确答案').fill('对');
  await dialog(page).locator('.samples .right').waitFor();
  await button(dialog(page), '存好').click();
  await dialog(page).getByText('自己写的题（1）').waitFor();

  // 用自带的模板：范围不对说清楚，改好能存，能去掉
  await button(dialog(page), '用一个模板').click();
  await dialog(page).getByLabel('模板', { exact: true }).selectOption('integer-arithmetic');
  const from = dialog(page).getByLabel('第一个数的范围：从');
  await from.fill('');
  expect(await button(dialog(page), '存好').isDisabled(), '参数没填完不应该能存');
  await from.fill('2');
  await button(dialog(page), '存好').click();
  await dialog(page).getByText('模板出的题（1）').waitFor();
  const drop = dialog(page).getByRole('button', { name: '去掉模板：整数计算' });
  await drop.click();
  await button(dialog(page), '再点一次就去掉').click();
  await dialog(page).getByText('模板出的题（0）').waitFor();
  await button(dialog(page), '关闭').click();

  // 藏起来、放回来；恢复原文；删除新建的
  await button(row('9加几'), '编辑：9加几').click();
  await dialog(page).getByText('藏起来、').click();
  await button(dialog(page), '藏起来').click();
  await panel(page).getByRole('button', { name: '放回来：9加几' }).click();
  await row('9加几').waitFor();
  await button(row('9加几'), '编辑：9加几').click();
  expect(await dialog(page).getByLabel('一句话说明').inputValue() === '家长改过的说明', '编辑时应该是导入后的内容');
  // 知识讲解：写得不对说清第几行、不让存；写对了卡片上一栏一栏列出来
  const lesson = dialog(page).getByLabel(/^知识讲解/);
  await lesson.fill('怎么算：先凑成十。\n忘了写栏目名');
  await dialog(page).getByText('知识讲解第 2 行要写成').waitFor();
  await button(dialog(page), '存好').click();
  expect(await dialog(page).count() === 1, '讲解写得不对不应该能存');
  await lesson.fill('怎么算：先凑成十。\n容易弄错：别忘了把剩下的加上。');
  await button(dialog(page), '存好').click();
  await dialog(page).waitFor({ state: 'detached' });
  await button(row('9加几'), '9加几').click();
  expect((await panel(page).locator('.lesson dt').allInnerTexts()).join() === '怎么算,容易弄错', '家长写的讲解应该一栏一栏显示在卡片上');
  await tab(page, '内容').click();
  await button(row('9加几'), '编辑：9加几').click();
  await dialog(page).getByText('藏起来、').click();
  await button(dialog(page), '恢复原来的内容').click();
  await button(dialog(page), '再点一次，改过的都不要了').click();
  await dialog(page).waitFor({ state: 'detached' });
  expect(await row('9加几').getByText('改过').count() === 0, '恢复原来的内容后不应该还算改过');
  // 布置过任务、记过错题的知识点删掉以后，待办、错题和孩子的首页都不能坏
  await button(row('认识钟表'), '认识钟表').click();
  await step(page, '练').click();
  await button(panel(page), '布置做题：认识钟表').click();
  await step(page, '讲').click();
  await button(panel(page), '布置讲一讲：认识钟表').click();
  await button(panel(page), '标记学过').click();
  await step(page, '补').click();
  await button(panel(page), '记错题').click();
  await button(panel(page), '记下来，找根源').click();
  await panel(page).getByText('错题记录（1 道没订正）').waitFor();
  await tab(page, '内容').click();
  await button(row('认识钟表'), '编辑：认识钟表').click();
  await dialog(page).getByText('藏起来、').click();
  await button(dialog(page), '删除').click();
  await button(dialog(page), '再点一次，连题目一起删除').click();
  await dialog(page).waitFor({ state: 'detached' });
  expect(await row('认识钟表').count() === 0, '删除后不应该还在');

  await tab(page, '错题').click();
  await panel(page).getByText('还没有错题').waitFor();
  await tab(page, '待办').click();
  await panel(page).getByText('今天布置的任务（0）').waitFor();

  // 孩子做导入的题：变数题每次换数，做对就点亮
  await user(page, '小宝').click();
  await openTitled(page, '凑十歌');
  await panel(page).getByRole('heading', { name: '凑十歌' }).waitFor();
  await startQuiz(page);
  for (let i = 0; i < 3; i++) {
    const prompt = await dialog(page).locator('.question').innerText();
    const varied = /(\d+)\s*\+/.exec(prompt);
    const right = varied ? String(10 - Number(varied[1])) : '好朋友';
    await dialog(page).getByRole('group', { name: '选项' }).getByRole('button', { name: right, exact: true }).click();
    await nextButton(page).click();
  }
  await dialog(page).getByRole('heading', { name: /亮起来了/ }).waitFor();

  // 重新打开应用以后还能撤销上次导入；孩子做过的留着
  await page.reload();
  await enterParent(page);
  await tab(page, '内容').click();
  await excel(page).click();
  await button(panel(page), '撤销上次录入').click();
  await button(panel(page), '再点一次，撤销上次录入').click();
  await panel(page).getByText(/后来改过、用过的 \d 个知识点、2 道题留着没动/).waitFor();
  expect(await row('凑十歌').count() === 1, '孩子做过的知识点不应该被撤销掉');
  expect(await button(panel(page), '撤销上次录入').count() === 0, '撤销过就不该再有这个按钮');
}

await report('录入内容检查', async (add) => {
  const app = await appServer('content');
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    await page.clock.install();
    await prepare(page, add);
    await run(page, app, (ok, what) => ok || add(what));
  } finally {
    await browser?.close();
    await app.remove();
  }
});
