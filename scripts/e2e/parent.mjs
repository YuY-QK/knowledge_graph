// 讲一讲和评价、记错题、连线和补充、学习规则、备份和恢复、删除孩子、清空
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, report } from './lib.mjs';
import {
  appServer, button, dialog, enterParent, fillKid, firstRun, panel, PIN, prepare, quizButton, recordCount, saveLearned, tab, typePin, user,
} from './app-lib.mjs';

const NODE = '10以内的加减法';
const star = (page, id) => page.locator(`[data-node="${id}"]`);
const label = (page, id) => star(page, id).getAttribute('aria-label');
const openCard = (page, id) => star(page, id).locator('.core').click();

async function explaining(page, expect) {
  await openCard(page, 'add10');
  await button(panel(page), `布置讲一讲：${NODE}`).click();
  await user(page, '小宝').click();
  await button(panel(page), '开始').click();
  // 一年级默认当面讲；写下来的话，不写不能交，写到一半关掉要问
  await button(dialog(page), '我讲完了').waitFor();
  await button(dialog(page), '写下来').click();
  expect(await button(dialog(page), '交给家长').isDisabled(), '没写字不应该能交');
  await dialog(page).getByRole('textbox').fill('合起来就用加法');
  await button(dialog(page), '关闭').click();
  await button(dialog(page), '接着写').click();
  expect(await dialog(page).getByRole('textbox').inputValue() === '合起来就用加法', '写到一半的内容应该还在');
  await button(dialog(page), '交给家长').click();
  await dialog(page).getByText('交好了').waitFor();
  await button(dialog(page), '好的').click();
  await panel(page).getByText('任务都做完').waitFor();
  expect((await label(page, 'add10')).includes('等家长评价'), '星图上应该标出等评价的');

  // 先说再练练：孩子看到没讲到的要点，任务又来了
  await enterParent(page);
  await panel(page).getByText('等你评价的讲解（1）').waitFor();
  await panel(page).getByText('合起来就用加法').waitFor();
  await panel(page).getByLabel('合起来用加法，拿走用减法').check();
  await button(panel(page), `再练练，重新布置：${NODE}`).click();
  await panel(page).getByText('等你评价的讲解').waitFor({ state: 'detached' });
  await user(page, '小宝').click();
  const home = await panel(page).innerText();
  expect(home.includes('再练练') && home.includes('可以想分与合') && !home.includes('拿走用减法'), '孩子应该只看到没讲到的要点');
  expect((await label(page, 'add10')).includes('待点亮'), '没讲明白不应该点亮');

  // 当面讲，讲明白了就点亮
  await button(panel(page), '开始').click();
  await button(dialog(page), '我讲完了').click();
  await button(dialog(page), '好的').click();
  await enterParent(page);
  await button(panel(page), `讲明白了，点亮：${NODE}`).click();
  await panel(page).getByText('等你评价的讲解').waitFor({ state: 'detached' });
  await user(page, '小宝').click();
  await panel(page).getByText('讲得真明白').waitFor();
  expect((await label(page, 'add10')).includes('亮着'), '讲明白了应该点亮');
}

async function mistakes(page, expect) {
  await enterParent(page);
  await openCard(page, 'add10');
  await button(panel(page), '记错题').click();
  expect(await panel(page).getByLabel('哪个知识点（学过的）').inputValue() === 'add10', '从卡片来记错题应该选好知识点');
  await button(panel(page), '试卷').click();
  await panel(page).getByLabel('错成了什么（可以不写）').fill('把 3 + 4 算成 8');
  await button(panel(page), '记下来').click();
  await panel(page).getByRole('region', { name: '可能的根源' }).getByText('数的分与合').first().waitFor();
  expect((await label(page, 'add10')).includes('1 道错题'), '星图上应该有错题数');
  await panel(page).getByText('没订正的错题（1）').waitFor();
  await button(panel(page), `已订正：${NODE}`).click();
  await panel(page).getByText('没订正的错题（0）').waitFor();
  await panel(page).getByRole('button', { name: `删除：${NODE}` }).click();
  await button(panel(page), '再点一次就删除').click();
  await panel(page).getByText('还没有错题').waitFor();
}

async function linking(page, expect) {
  await openCard(page, 'add10');
  await button(panel(page), '连线').click();
  await dialog(page).getByLabel('和哪个知识点连').selectOption({ label: '数的分与合' });
  await button(dialog(page), '先会数的分与合，才能学这个').click();
  await dialog(page).getByText('已经').waitFor();
  expect(await button(dialog(page), '连上').isDisabled(), '已有的前置不应该能再连');
  await dialog(page).getByLabel('和哪个知识点连').selectOption({ label: '9加几' });
  await button(dialog(page), '容易弄混').click();
  await dialog(page).getByLabel('说明（可以不写）').fill('都要想加法');
  await button(dialog(page), '连上').click();
  await panel(page).getByText('都要想加法').waitFor();
  expect(await page.locator('.links-on-map path').count() === 1, '星图上应该有一条虚线');
  await button(panel(page), '加补充').click();
  await dialog(page).getByRole('textbox').fill('看这个视频 https://example.com/a，很清楚');
  await button(dialog(page), '存好').click();
  const link = panel(page).getByRole('link', { name: 'https://example.com/a' });
  await link.waitFor();
  expect(await link.getAttribute('target') === '_blank', '补充里的网址应该在新窗口打开');
  await user(page, '小宝').click();
  await openCard(page, 'add10');
  await panel(page).getByText('很清楚').waitFor();
  expect(await panel(page).getByRole('button', { name: /断开|删除/ }).count() === 0, '孩子不应该能断开或删除');
  await enterParent(page);
  await openCard(page, 'add10');
  await button(panel(page), '断开：9加几').click();
  await button(panel(page), '再点一次就断开').click();
  await panel(page).getByText('都要想加法').waitFor({ state: 'detached' });
  await button(panel(page), '删除这条补充').click();
  await button(panel(page), '再点一次就删除').click();
  await panel(page).getByText('很清楚').waitFor({ state: 'detached' });
}

async function rules(page, expect) {
  await tab(page, '设置').click();
  await button(panel(page).getByRole('group', { name: '每次做几道题' }), '5 道').click();
  await button(panel(page).getByRole('group', { name: '怎样算点亮' }), '最多错 1 道').click();
  // 换密码
  await button(panel(page), '改 4 位密码').click();
  for (let i = 0; i < 2; i++) await typePin(page, '1357');
  await dialog(page).waitFor({ state: 'detached' });
  await user(page, '小宝').click();
  await user(page, '家长').click();
  await typePin(page, PIN);
  await dialog(page).getByText('不对').waitFor();
  await typePin(page, '1357');
  await tab(page, '待办').waitFor();
  // 5 道题，错 1 道也点亮
  await user(page, '小宝').click();
  await openCard(page, 'split10');
  await quizButton(page).click();
  const dots = await dialog(page).locator('.dots').getAttribute('aria-label');
  expect(/5/.test(dots), `应该是 5 道题：${dots}`);
  await button(dialog(page), '关闭').click();
}

async function backups(page, app, expect) {
  await enterParent(page, '1357');
  await tab(page, '孩子').click();
  await button(panel(page), '添加孩子').click();
  await fillKid(page, '二宝', 1);
  await saveLearned(page);
  await tab(page, '设置').click();
  const [file] = await Promise.all([page.waitForEvent('download'), button(panel(page), '下载备份').click()]);
  expect(/^知识星图备份-\d{4}-\d\d-\d\d\.txt$/.test(file.suggestedFilename()), `备份文件名不对：${file.suggestedFilename()}`);
  const backup = readFileSync(await file.path(), 'utf8');
  expect(backup.includes('二宝') && !backup.includes('"lock"'), '备份里应该有孩子，不应该有密码');
  await panel(page).getByText('上次备份：今天').waitFor();
  const put = (name, text) => {
    writeFileSync(join(app.temp, name), text);
    return dialog(page).locator('input[type="file"]').setInputFiles(join(app.temp, name));
  };

  // 删除孩子：密码不对删不掉，删掉后只少他的
  await tab(page, '孩子').click();
  await button(panel(page), '删除：小宝').click();
  await button(dialog(page), '删除小宝').click();
  await typePin(page, PIN);
  await dialog(page).getByText('不对').waitFor();
  await typePin(page, '1357');
  await dialog(page).getByText('已经从这台设备删掉了').waitFor();
  await button(dialog(page), '好的').click();
  expect(await user(page, '小宝').count() === 0 && await user(page, '二宝').count() === 1, '应该只少小宝');
  expect(await panel(page).getByRole('button', { name: '删除：二宝' }).count() === 0, '只剩一个孩子时不能删');

  // 恢复：坏的不用；默认不找回删掉的，选了才找回来
  await tab(page, '设置').click();
  await button(panel(page), '从备份恢复').click();
  await put('坏.txt', backup.replace('二宝', '三宝'));
  await dialog(page).getByText('不完整').waitFor();
  await put('好.txt', backup);
  expect(await button(dialog(page), '恢复').isDisabled(), '没有要加的，不选找回来就不能点恢复');
  await dialog(page).getByLabel(/也找回来/).check();
  await button(dialog(page), '恢复').click();
  await dialog(page).getByText('恢复好了').waitFor();
  await button(dialog(page), '去看看').click();
  await user(page, '小宝').click();
  expect((await label(page, 'add10')).includes('亮着'), '恢复后学习进度应该回来');

  // 清空：回到欢迎页，预置内容还在；再从备份恢复不了旧密码也能用
  await enterParent(page, '1357');
  await tab(page, '设置').click();
  await button(panel(page), '清空全部数据').click();
  await button(dialog(page), '清空全部数据').click();
  await typePin(page, '1357');
  await dialog(page).getByText('已经清空').waitFor();
  await button(dialog(page), '好的').click();
  await button(page, '添加孩子').waitFor();
  await page.reload();
  await button(page, '添加孩子').waitFor();
  expect(await recordCount(page) > 0, '清空要留下删除标记');
}

await report('家长功能检查', async (add) => {
  const app = await appServer('parent');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    await prepare(page, add);
    await page.goto(app.base);
    await firstRun(page, { name: '小宝', grade: 1, ticks: ['10以内数的认识', '数的分与合', NODE] });
    await enterParent(page);
    await explaining(page, expect);
    await mistakes(page, expect);
    await linking(page, expect);
    await rules(page, expect);
    await backups(page, app, expect);
  } finally {
    await browser?.close();
    await app.remove();
  }
});
