// 家长锁（连错要等、自动上锁、从后台回来）和存不进去时的提示
import { chromium, report } from './lib.mjs';
import {
  answer, appServer, backToMap, button, dialog, enterParent, failWrites, fillKid, finishQuiz, firstRun, missTwice, nextButton,
  openCard, panel, PIN, prepare, startQuiz, step, tab, toMap, typePin, asKid, user,
  recordCount,
} from './app-lib.mjs';

const NODE = '10以内的加法';
const SAVE_FAILED = '没有存成功，请再试一次';

const inParent = async (page) => (await panel(page).getByRole('tab', { name: '待办' }).count()) === 1;
const locked = async (page, expect, what) => {
  await panel(page).getByRole('heading', { name: /^小宝，/ }).waitFor().catch(() => {});
  expect(!(await inParent(page)) && (await dialog(page).count()) === 0, what);
};

async function lockChecks(page, expect) {
  await user(page, '家长').click();
  for (let i = 0; i < 5; i++) await typePin(page, '0000');
  await dialog(page).getByText(/错了太多次，请过 \d+ 秒再试/).waitFor();
  expect(await button(dialog(page), '1').isDisabled(), '等待时数字键应该不能点');
  await page.keyboard.type(PIN);
  expect(!(await inParent(page)), '等待时输对密码也不能进');
  await button(dialog(page), '关闭').click();
  await page.reload();
  await user(page, '家长').click();
  await dialog(page).getByText(/错了太多次/).waitFor();
  await page.clock.fastForward('01:01');
  await dialog(page).getByText(/错了太多次/).waitFor({ state: 'detached' });
  await typePin(page, PIN);
  await tab(page, '待办').click();

  await page.clock.fastForward('04:00');
  expect(await inParent(page), '4 分钟不应该锁');
  await tab(page, '孩子').click();
  await page.clock.fastForward('04:00');
  expect(await inParent(page), '中间点过，应该重新计时');
  await button(panel(page), '添加孩子').click();
  await page.clock.fastForward('05:01');
  await locked(page, expect, '5 分钟没操作应该锁上，回到孩子，弹层关掉');

  // 从后台回来：时间跳过去了，定时器还没走
  await enterParent(page);
  // 家长页面画出来以后才开始计时，等它开始再跳时间
  await page.waitForTimeout(200);
  await page.clock.setSystemTime((await page.evaluate(() => Date.now())) + 6 * 60_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await locked(page, expect, '从后台回来超过 5 分钟应该锁上');

  await enterParent(page);
  await page.reload();
  await page.locator('.route-page').waitFor();
  expect(!(await inParent(page)), '重新打开应该从孩子开始');
}

async function writeChecks(page, expect) {
  await enterParent(page);
  await failWrites(page, true);
  await button(panel(page), `布置做题：${NODE}`).click();
  await panel(page).getByText(SAVE_FAILED).waitFor();
  expect((await panel(page).getByRole('button', { name: /^撤回/ }).count()) === 0, '没存上不应该出现任务');
  await failWrites(page, false);
  await button(panel(page), `布置做题：${NODE}`).click();
  await button(panel(page), `撤回：${NODE}`).waitFor();

  await tab(page, '孩子').click();
  await button(panel(page), '添加孩子').click();
  await failWrites(page, true);
  await dialog(page).getByLabel('昵称（最多 8 个字）').fill('大宝');
  await button(dialog(page), '下一步：学到哪了').click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  await failWrites(page, false);
  await fillKid(page, '大宝', 3);
  await failWrites(page, true);
  await button(dialog(page), '存好').click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  await failWrites(page, false);
  await button(dialog(page), '存好').click();
  await dialog(page).waitFor({ state: 'detached' });

  // 做题：存不进去时答案留着，再试一次只记一次
  await asKid(page, '小宝');
  await button(panel(page), '开始').click();
  await missTwice(page);
  await nextButton(page).click();
  await answer(page);
  await nextButton(page).click();
  await failWrites(page, true);
  await answer(page);
  await nextButton(page).click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  expect((await dialog(page).getByRole('heading', { name: /答对了|亮起来了|记得更牢了/ }).count()) === 0, '没存上不能显示结果');
  await failWrites(page, false);
  await button(dialog(page), '再试一次').click();
  await dialog(page).getByRole('heading', { name: '答对了 2 道' }).waitFor();
  await button(dialog(page), '回去再看看').click();
  const badge = page.locator('[data-node="add10"] .badge');
  expect((await badge.textContent()) === '2', `错题应该只记一次：${await badge.textContent()}`);

  // 中途关掉时存不进去
  await openCard(page, 'add10');
  await startQuiz(page);
  await failWrites(page, true);
  await answer(page, false);
  await button(dialog(page), '关闭').click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  await failWrites(page, false);
  await button(dialog(page), '再试一次').click();
  await dialog(page).waitFor({ state: 'detached' });
  expect((await badge.textContent()) === '3', '再试一次后错题应该记上');

  // 写到一半出错：先写进去的那条也要撤回
  await startQuiz(page);
  for (let i = 0; i < 2; i++) {
    await answer(page);
    await nextButton(page).click();
  }
  const before = await recordCount(page);
  await failWrites(page, 'half');
  await answer(page);
  await button(dialog(page), '关闭').click();
  await dialog(page).getByText(SAVE_FAILED).waitFor();
  await failWrites(page, false);
  const left = (await recordCount(page)) - before;
  expect(left === 0, `写到一半出错时，应该一条都不留，实际留下 ${left} 条`);
  await button(dialog(page), '不存了，关掉').click();
  await dialog(page).waitFor({ state: 'detached' });

  // 答完最后一题直接关掉，也算做完
  await startQuiz(page);
  for (let i = 0; i < 2; i++) {
    await answer(page);
    await nextButton(page).click();
  }
  await answer(page);
  await button(dialog(page), '关闭').click();
  await dialog(page).waitFor({ state: 'detached' });
  expect((await page.locator('[data-node="add10"]').getAttribute('class')).includes('lit'), '全部答完后关掉应该算数');

  // 做题途中任务被另一个窗口撤回，照样能做完
  // 点亮以后不在待复习清单里了，从知识卡片布置
  await enterParent(page);
  await openCard(page, 'add10');
  await step(page, '练').click();
  await button(panel(page), `布置做题：${NODE}`).click();
  await button(panel(page), `已布置做题：${NODE}`).waitFor();
  await asKid(page, '小宝');
  await button(panel(page), '开始').click();
  await answer(page);
  const other = await page.context().newPage();
  await other.goto(page.url());
  await enterParent(other);
  await button(panel(other), `撤回：${NODE}`).click();
  await button(panel(other), `撤回：${NODE}`).waitFor({ state: 'detached' });
  await other.close();
  await nextButton(page).click();
  for (let i = 0; i < 2; i++) {
    await answer(page);
    await nextButton(page).click();
  }
  await dialog(page).getByRole('heading', { name: /记得更牢了/ }).waitFor();
  await backToMap(page).click();
}

/** 做到一半应用被关掉、页面刷新：答过的都在 */
async function killedChecks(page, expect) {
  const star = page.locator('[data-node="add9"]');
  const restart = async () => {
    // 刚答完那一下还在存，等一等再关
    await page.waitForTimeout(300);
    await page.reload();
    await toMap(page);
    await openCard(page, 'add9');
  };
  await openCard(page, 'add9');
  await startQuiz(page);
  await answer(page, false);
  await button(dialog(page), '算错了').click();
  await restart();
  expect((await star.locator('.badge').textContent()) === '1', '答错后刷新，错题应该记上');
  expect(!(await star.getAttribute('class')).includes('lit'), '没做完不应该点亮');
  await step(page, '补').click();
  await panel(page).getByText('算错了').first().waitFor();

  // 补对的算订正，前面那道旧的还在
  await startQuiz(page);
  await answer(page, false);
  await nextButton(page).click();
  await answer(page);
  await restart();
  expect((await star.locator('.badge').textContent()) === '1', `当场补对的应该算订正：${await star.locator('.badge').textContent()}`);

  // 最后一题答完，没点“看结果”
  await startQuiz(page);
  for (let i = 0; i < 2; i++) {
    await answer(page);
    await nextButton(page).click();
  }
  await answer(page);
  await restart();
  expect((await star.getAttribute('class')).includes('lit'), '全部答完后刷新应该算数');
  expect((await star.locator('.badge').count()) === 0, '全对应该订正以前的错题');
}

await report('家长锁和存储检查', async (add) => {
  const app = await appServer('guard');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 820, height: 1180 } });
    const page = await context.newPage();
    await prepare(page, add);
    await page.clock.install();
    await page.goto(app.base);
    await firstRun(page, { name: '小宝', grade: 1, ticks: ['6～10各数的认识', '5以内数的分与合', NODE] });
    await lockChecks(page, expect);
    await writeChecks(page, expect);
    await killedChecks(page, expect);
    // 三道题全做对，走一遍结果页
    await openCard(page, 'add10');
    await startQuiz(page);
    await finishQuiz(page);
    await dialog(page).getByRole('heading', { name: /记得更牢了/ }).waitFor();
  } finally {
    await browser?.close();
    await app.remove();
  }
});
