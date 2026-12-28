// 今天的路线和学习情况：孩子一步步做，家长看得到做到哪、哪里薄弱。SHOTS=目录 时另存截图
import { join } from 'node:path';
import {
  answer, appServer, button, dialog, enterParent, failWrites, finishQuiz, firstRun, missTwice, nextButton, openTitled, panel, prepare, quizButton, step, tab, toMap, user,
} from './app-lib.mjs';
import { chromium, inspect, report } from './lib.mjs';

const TICKS = ['10以内的加法'];
const SIZES = [[1180, 820], [820, 1180], [1133, 744], [1440, 900], [390, 800]];
const route = (page) => page.locator('.route-page');
const rail = (page) => page.getByRole('list', { name: '今天的几步' }).getByRole('listitem');
const states = async (page) => (await rail(page).evaluateAll((all) => all.map((one) => one.className))).join(' ');
const start = (page) => route(page).getByRole('button', { name: /^(开始|接着做)$/ }).click();
const onward = (page) => button(dialog(page), '接着走今天的路线').click();

await report('今天的路线和学习情况检查', async (add) => {
  const expect = (ok, what) => ok || add(what);
  const server = await appServer('route');
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
    await prepare(page, add);
    /** 几种尺寸都看一遍 */
    const look = async (name) => {
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        for (const problem of await page.evaluate(inspect)) add(`${name} ${width}×${height}：${problem}`);
        if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}-${width}.png`) });
      }
      await page.setViewportSize({ width: 1180, height: 820 });
    };

    await page.goto(server.base);
    await firstRun(page, { name: '小宝', grade: 1, ticks: TICKS });

    // 打开就是路线，看不到星图；一个“开始”
    await page.reload();
    await route(page).waitFor();
    expect((await page.locator('.star-map').count()) === 0, '孩子打开应该先看到路线，不是星图');
    expect((await rail(page).count()) === 2, `只有学新的和讲一讲两步，现在是 ${await rail(page).count()} 步`);
    expect((await states(page)) === 'now todo', '第一步应该是正在做');
    await look('路线-没开始');

    // 存不上要说，存上以后照样能做
    await failWrites(page, true);
    await start(page);
    await route(page).getByText(/没有存成功/).waitFor({ state: 'attached' });
    await failWrites(page, false);
    await button(dialog(page), '关闭').click();

    // 学过的直接做题；中途退出，这一步还在
    await start(page);
    await answer(page);
    await button(dialog(page), '关闭').click();
    expect((await states(page)) === 'now todo', '中途退出，这一步不应该算做完');
    await start(page);
    await finishQuiz(page);
    expect((await dialog(page).getByText(/^下一颗：/).count()) === 0, '路线里做完不应该推荐别的星星');
    await onward(page);
    expect((await states(page)) === 'done now', '做完一步应该往前走一格');

    // 关掉重开，接着刚才的
    await page.reload();
    await route(page).waitFor();
    expect((await states(page)) === 'done now', '重新打开应该接着做');
    await look('路线-做了一步');

    // 逛星图再回来
    await toMap(page);
    await button(panel(page), '回今天的路线').click();
    await start(page);
    await button(dialog(page), '准备好了，请家长来听').click();
    await button(dialog(page), '等一会儿').click();
    await route(page).getByRole('heading', { name: /今天的都做完啦/ }).waitFor();
    await look('路线-做完');

    // 错几道，家长看得到
    await toMap(page);
    await openTitled(page, '10以内的加法');
    await step(page, '练').click();
    await quizButton(page).click();
    for (let i = 0; i < 3; i++) {
      await missTwice(page);
      await nextButton(page).click();
    }
    await button(dialog(page), '关闭').click();

    // 有讲解等评价，先到待办；再看情况
    await user(page, '家长').click();
    await dialog(page).getByRole('status', { name: '已输入 0 位' }).waitFor();
    for (const digit of '2580') await button(dialog(page), digit).click();
    await panel(page).getByRole('tab', { name: '待办', selected: true }).waitFor();
    await tab(page, '情况').click();
    const text = (await panel(page).innerText()).replace(/\s+/g, '');
    for (const want of ['小宝的学习情况', '有1个讲解等你评价', '今天2步都做完了', '1天，共7天', '6道错题，错在哪', '最薄弱的1个地方', '一共6道']) {
      expect(text.includes(want), `学习情况应该写着“${want}”：${text.slice(0, 400)}`);
    }
    await look('情况');
    // 内容少、屏幕高的时候，面板顶上不能多出一块
    await page.setViewportSize({ width: 1180, height: 3000 });
    const gap = await page.evaluate(() => {
      const panel = document.querySelector('.panel');
      return panel.querySelector('.parent').getBoundingClientRect().top - panel.getBoundingClientRect().top - parseFloat(getComputedStyle(panel).paddingTop);
    });
    expect(gap <= 1, `“情况”顶上多出了 ${gap} 像素`);
    await page.setViewportSize({ width: 1180, height: 820 });
    await button(panel(page), '近 30 天').click();
    await look('情况-30天');
    await panel(page).locator('.weak li').getByRole('button').last().click();
    await panel(page).getByRole('button', { name: /^已布置：/ }).waitFor();

    // 布置的马上排进今天的路线
    await user(page, '小宝').click();
    await route(page).waitFor();
    expect((await rail(page).count()) === 3, '家长后来布置的应该排在后面');
    expect((await states(page)) === 'done done now', '前两步还是做完的');
    await start(page);
    await panel(page).getByRole('tab', { name: /^学/, selected: true }).waitFor().catch(() => add('没学过的根源应该先看讲解'));
    await button(panel(page), '回路线').click();
    await route(page).waitFor();
    await enterParent(page);
    await tab(page, '情况').click();
    await panel(page).getByText('今天：第 3 步，共 3 步').waitFor();
  } finally {
    await browser.close();
    await server.remove();
  }
});
