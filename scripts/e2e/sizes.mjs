// 在几种尺寸下把每个弹层和家长页面都打开一遍，查横向滚动、点击区域和按钮名字
import { readFileSync } from 'node:fs';
import { chromium, inspect, report } from './lib.mjs';
import {
  answer, appServer, button, dialog, enterParent, fillKid, nextButton, panel, toMap, PIN, prepare, saveLearned, step, tab, typePin, asKid, user,
} from './app-lib.mjs';
import { SAMPLE } from '../../apps/web/src/usecases/content/template.ts';
import { readWorkbook, writeWorkbook } from '../../apps/web/src/usecases/content/xlsx.ts';

const sizes = [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 507, height: 820 },
  { width: 390, height: 800 },
];
const NODE = '10以内的加法';

const LONG = '一二三四五六七八九十一二三四五六';

/** 内容页和录入用的弹层 */
async function contents(page, look) {
  await tab(page, '内容').click();
  await look('内容页');
  await panel(page).getByText('用 Excel 表格导入、导出').click();
  await look('内容页：Excel');
  await button(panel(page), '导入表格').click();
  await button(dialog(page), '下载模板').waitFor();
  await look('导入：选文件');
  const [template] = await Promise.all([page.waitForEvent('download'), button(dialog(page), '下载模板').click()]);
  // 去掉例子标记，就是一份能导入的表格；再留一行有问题的
  const sheets = await readWorkbook(new Uint8Array(readFileSync(await template.path())));
  const rows = sheets.slice(1).map(({ name, rows: [head, ...rest] }) => ({
    name,
    columns: head.map((title) => ({ title, width: 10 })),
    rows: [...rest.map((row) => row.map((cell) => cell.replace(SAMPLE, ''))), [LONG, '没有这一册']],
  }));
  await dialog(page).locator('input[type="file"]').setInputFiles({
    name: `${LONG}.xlsx`, mimeType: 'application/octet-stream', buffer: Buffer.from(writeWorkbook(rows)),
  });
  await dialog(page).getByRole('heading', { name: '导入前看一看' }).waitFor();
  for (const one of await dialog(page).locator('summary').all()) await one.click();
  await look('导入：预览');
  await button(dialog(page), '导入').click();
  await dialog(page).getByText('导入好了').waitFor();
  await look('导入：完成');
  await button(dialog(page), '撤销这次导入').click();
  await dialog(page).getByText('已经撤销').waitFor();
  await button(dialog(page), '关掉').click();

  await button(panel(page), '新建知识点').click();
  await dialog(page).getByLabel('名字（最多 16 个字）').fill(LONG);
  await dialog(page).getByLabel('再加一个要先会的').selectOption({ label: NODE });
  await button(dialog(page), '关闭').click();
  await look('新建知识点');
  await button(dialog(page), '接着写').click();
  await button(dialog(page), '存好').click();
  await dialog(page).getByRole('heading', { name: `题目 · ${LONG}` }).waitFor();
  await button(dialog(page), '写一道题').click();
  await dialog(page).getByLabel('题目', { exact: true }).fill(LONG.repeat(3));
  await dialog(page).getByLabel('正确答案').fill('16');
  await dialog(page).locator('.samples .right').first().waitFor();
  await look('写题');
  await button(dialog(page), '存好').click();
  await button(dialog(page), '一次写很多道').click();
  await dialog(page).getByLabel('第 1 行：题目').fill(LONG.repeat(3));
  await button(dialog(page), '存好').click();
  await dialog(page).locator('.entry .bad').waitFor();
  await look('一次写很多道');
  await button(dialog(page), '返回').click();
  await button(dialog(page), '不要了').click();
  await button(dialog(page), '用一个模板').click();
  await look('用一个模板');
  const type = dialog(page).getByLabel('模板', { exact: true });
  const types = await type.locator('option').evaluateAll((all) => all.map((one) => one.value).filter(Boolean));
  for (const one of types) {
    await type.selectOption(one);
    await look(`自带的模板 ${one}`);
  }
  await button(dialog(page), '存好').click();
  await dialog(page).getByText('模板出的题（1）').waitFor();
  await look('题目');
  await button(dialog(page), '关闭').click();
  const row = panel(page).locator('.book-list li').filter({ hasText: LONG });
  await look('有新建知识点的内容页');
  await row.getByRole('button', { name: /^编辑/ }).click();
  await dialog(page).getByText('藏起来、').click();
  await look('编辑知识点');
  await button(dialog(page), '藏起来').click();
  await panel(page).getByText('藏起来的（1）').waitFor();
  await look('有藏起来的内容页');

  await button(panel(page), '一次加很多个').click();
  await dialog(page).getByLabel('第 1 行：名字').fill(NODE);
  await dialog(page).getByLabel('第 2 行：名字').fill(LONG.slice(1));
  await dialog(page).locator('.entry .bad').waitFor();
  await look('一次加很多个');
  await button(dialog(page), '关闭').last().click();
  await button(dialog(page), '不要了').click();
  await templates(page, look);
}

/** 模板：每个例子都打开编辑，每种图都看一遍 */
async function templates(page, look) {
  await panel(page).getByRole('button', { name: /^模板/ }).click();
  await look('模板页');
  for (const kind of ['加减乘除', '比大小', '分数计算', '正负数', '两个数相乘', '看图求面积', '认钟面', '看左边选右边']) {
    await button(panel(page), '新建模板').click();
    await look('新建模板');
    await dialog(page).locator('.kinds button').filter({ hasText: kind }).click();
    for (const one of await dialog(page).locator('summary').all()) await one.click();
    await dialog(page).getByLabel('模板名字（最多 16 个字）').fill(`${LONG.slice(6)}${kind.slice(-6)}`);
    await look(`模板：${kind}`);
    if (kind === '看图求面积') {
      const figures = dialog(page).locator('.figure-list button');
      await button(dialog(page), '换一种图').click();
      await look('选图');
      for (let i = 0, total = await figures.count(); i < total; i++) {
        await figures.nth(i).click();
        await look(`模板用的第 ${i + 1} 种图`);
        await button(dialog(page), '换一种图').click();
      }
      await figures.filter({ hasText: '平面图形' }).click();
    }
    await button(dialog(page), '存好').click();
    await dialog(page).getByRole('heading', { name: /^用模板/ }).waitFor();
    await look(`用模板：${kind}`);
    await dialog(page).getByLabel('名字（最多 16 个字）').fill(`${LONG.slice(6)}用${kind.slice(0, 5)}`);
    await button(dialog(page), '存好').click();
    await dialog(page).getByText('已经用到').waitFor();
    await look(`用好模板：${kind}`);
    await button(dialog(page), '关闭').first().click();
  }
  await look('有模板的模板页');
}

/** 连线、补充、设置、备份、删除 */
async function extras(page, look) {
  await tab(page, '待办').click();
  await button(panel(page), NODE).first().click();
  await step(page, '补').click();
  await button(panel(page), '连线').click();
  await dialog(page).getByLabel('和哪个知识点连').selectOption({ label: '9加几' });
  await look('连线');
  await button(dialog(page), '连上').click();
  await button(panel(page), '加补充').click();
  await look('加补充');
  await dialog(page).getByRole('textbox').fill(`https://example.com/${'a'.repeat(80)}`);
  await button(dialog(page), '存好').click();
  await panel(page).getByRole('link', { name: /example/ }).waitFor();
  await look('有连线和补充的卡片');
  await tab(page, '设置').click();
  await look('设置');
  const [backup] = await Promise.all([page.waitForEvent('download'), button(panel(page), '下载备份').click()]);
  await button(panel(page), '从备份恢复').click();
  await dialog(page).locator('input[type="file"]').setInputFiles(await backup.path());
  await button(dialog(page), '恢复').waitFor();
  await look('从备份恢复');
  await button(dialog(page), '关闭').click();
  await button(panel(page), '清空全部数据').click();
  await look('清空');
  await button(dialog(page), '清空全部数据').click();
  await look('删除前输密码');
  await button(dialog(page), '关闭').click();
  await button(dialog(page), '算了').click();
}

async function walk(page, look) {
  await look('欢迎页');
  await button(page, '添加孩子').click();
  await look('设密码');
  await typePin(page, PIN);
  await dialog(page).getByRole('heading', { name: '再输一次' }).waitFor();
  await typePin(page, '1111');
  await dialog(page).getByText('两次不一样').waitFor();
  await look('密码两次不一样');
  await typePin(page, PIN);
  await dialog(page).getByRole('heading', { name: '再输一次' }).waitFor();
  await typePin(page, PIN);
  await dialog(page).getByRole('heading', { name: '添加孩子' }).waitFor();
  await button(dialog(page), '下一步：学到哪了').click();
  await look('孩子资料');
  await fillKid(page, '一二三四五六七八', 1);
  await look('学到哪了');
  await saveLearned(page, ['6～10各数的认识', '5以内数的分与合', NODE]);
  await toMap(page);

  await user(page, '家长').click();
  await dialog(page).getByText('忘了密码：连上同步的设备才能重新设').waitFor();
  await look('输密码');
  await typePin(page, PIN);
  await tab(page, '待办').click();
  await look('待办');
  await button(panel(page), `布置做题：${NODE}`).click();
  await button(panel(page), `撤回：${NODE}`).waitFor();
  await look('有任务的待办');
  await tab(page, '错题').click();
  await button(panel(page), '记下来，找根源').click();
  await panel(page).getByText('先选一个知识点').waitFor();
  await look('错题页没选知识点');
  await panel(page).getByLabel('哪个知识点').selectOption({ label: NODE });
  await panel(page).getByLabel(/^错成了什么/).fill('3 + 4 写成了 8'.repeat(6));
  await button(panel(page), '记下来，找根源').click();
  await button(panel(page), '再记一笔').waitFor();
  await look('记完错题');
  await button(panel(page), `删除：${NODE}`).click();
  await look('问要不要删错题');
  await tab(page, '待办').click();
  await button(panel(page), NODE).first().click();
  await look('家长的卡片');
  for (const name of ['做', '练', '讲', '补']) {
    await step(page, name).click();
    await look(`家长卡片的“${name}”`);
  }
  await button(panel(page), '找根源').click();
  await look('家长的卡片和根源');
  await contents(page, look);
  await extras(page, look);
  await tab(page, '孩子').click();
  await look('孩子页');
  await button(panel(page), '添加孩子').click();
  await fillKid(page, '大宝大宝大宝大宝', 9);
  await look('初三学到哪了');
  await saveLearned(page);
  await look('两个孩子的孩子页');

  await asKid(page, '一二三四五六七八');
  await look('孩子首页');
  await button(panel(page), '开始').first().click();
  await look('做题');
  await answer(page, false);
  await look('答错');
  await nextButton(page).click();
  await look('补一道');
  await answer(page, false);
  for (let i = 0; i < 2; i++) {
    await nextButton(page).click();
    await answer(page);
  }
  await nextButton(page).click();
  await dialog(page).getByRole('heading', { name: '答对了 2 道' }).waitFor();
  await look('没通过');
  await button(dialog(page), '再做一次').click();
  for (let i = 0; i < 3; i++) {
    await answer(page);
    await nextButton(page).click();
  }
  await dialog(page).getByRole('heading', { name: /亮起来了/ }).waitFor();
  await look('通过');
  await dialog(page).getByRole('button', { name: /^下一颗：/ }).click();
  await look('孩子的卡片');

  for (const name of ['做', '练', '补', '讲']) {
    await step(page, name).click();
    await look(`卡片的“${name}”`);
  }
  await button(panel(page), '开始讲').click();
  await look('讲一讲');
  await button(dialog(page), '写下来').click();
  await button(dialog(page), '讲完了，交给家长').click();
  await dialog(page).getByText('先写几句，再交给家长').waitFor();
  await look('写下来');
  await dialog(page).getByRole('textbox').fill(`数一数有几个。${'9'.repeat(80)}\n`.repeat(8));
  await button(dialog(page), '关闭').click();
  await look('没交就关');
  await button(dialog(page), '接着写').click();
  await button(dialog(page), '讲完了，交给家长').click();
  await button(dialog(page), '家长来了').waitFor();
  await look('交给家长了');
  await dialog(page).getByText('看看参考讲解').click();
  await look('参考讲解');
  await button(dialog(page), '等一会儿').click();
  await look('等评价的卡片');
  await button(panel(page), '返回').click();
  await look('等评价的首页');
  await enterParent(page);
  await look('等评价的待办');
  await panel(page).locator('.reviews .point').first().getByRole('button', { name: '错', exact: true }).click();
  await look('标了对错的待办');
  await panel(page).getByRole('button', { name: /^再练练，重新布置/ }).click();
  await panel(page).getByText('重新布置了').waitFor();
  await look('评价完的待办');
  await asKid(page, '一二三四五六七八');
  await look('有评价结果的首页');
  await button(panel(page), '开始').click();
  await look('再讲一次');
  await button(dialog(page), '关闭').click();

  // 自带的题型改成自己填答案
  const other = '6～10各数的认识';
  await enterParent(page);
  await tab(page, '内容').click();
  await panel(page).getByRole('button', { name: /^知识点/ }).first().click();
  const row = panel(page).getByRole('button', { name: `题目：${other}`, exact: true });
  if (!(await row.isVisible())) await panel(page).locator('summary').filter({ hasText: '一年级上册' }).click();
  await row.click();
  await dialog(page).getByRole('button', { name: /^改范围/ }).first().click();
  await dialog(page).getByLabel(/^孩子怎么答/).selectOption({ label: '自己填答案' });
  await look('改在这里怎么出题');
  await button(dialog(page), '存好').click();
  await dialog(page).getByText('孩子自己填').first().waitFor();
  await button(dialog(page), '关闭').click();
  await tab(page, '待办').click();
  await button(panel(page), `布置做题：${other}`).click();
  await button(panel(page), `撤回：${other}`).first().waitFor();
  await asKid(page, '一二三四五六七八');
  await button(panel(page), '开始').last().click();
  await dialog(page).getByRole('group', { name: '把答案填在空格里' }).waitFor();
  await look('自己填');
  for (const key of '99999') await button(dialog(page), key).click();
  await look('自己填了很长的数');
  await button(dialog(page), '填好了').click();
  await button(dialog(page), '再来一道同类的').waitFor();
  await look('自己填错了');
}

await report('各尺寸检查', async (add) => {
  const app = await appServer('sizes');
  let browser;
  try {
    browser = await chromium.launch();
    await Promise.all(
      sizes.map(async (size) => {
        const where = `${size.width}x${size.height}`;
        let count = 0;
        const fail = (what) => {
          count += 1;
          add(`${where}：${what}`);
        };
        const context = await browser.newContext({ viewport: size });
        const page = await context.newPage();
        await prepare(page, fail);
        await page.goto(app.base);
        try {
          await walk(page, async (name) => {
            for (const problem of await page.evaluate(inspect)) fail(`${name}${problem}`);
          });
        } catch (error) {
          fail(`${error.message}（${/sizes\.mjs:\d+/.exec(error.stack)?.[0]}）`);
        }
        console.log(`弹层和家长页面 ${where}：${count ? `${count} 个问题` : '通过'}`);
        await context.close();
      }),
    );
  } finally {
    await browser?.close();
    await app.remove();
  }
});
