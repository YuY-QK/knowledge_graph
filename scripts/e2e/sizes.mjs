// 在几种尺寸下把每个弹层和家长页面都打开一遍，查横向滚动、点击区域和按钮名字
import { chromium, inspect, report } from './lib.mjs';
import {
  answer, appServer, button, dialog, enterParent, fillKid, nextButton, panel, PIN, prepare, saveLearned, tab, typePin, user,
} from './app-lib.mjs';

const sizes = [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 507, height: 820 },
  { width: 390, height: 800 },
];
const NODE = '10以内的加减法';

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
  await saveLearned(page, ['10以内数的认识', '数的分与合', NODE]);

  await user(page, '家长').click();
  await dialog(page).getByText('忘了密码的找回功能还没做好').waitFor();
  await look('输密码');
  await typePin(page, PIN);
  await tab(page, '待办').waitFor();
  await look('待办');
  await button(panel(page), `布置做题：${NODE}`).click();
  await button(panel(page), `撤回：${NODE}`).waitFor();
  await look('有任务的待办');
  await button(panel(page), NODE).first().click();
  await button(panel(page), '找根源').click();
  await look('家长的卡片');
  await tab(page, '孩子').click();
  await look('孩子页');
  await button(panel(page), '添加孩子').click();
  await fillKid(page, '大宝大宝大宝大宝', 9);
  await look('初三学到哪了');
  await saveLearned(page);
  await look('两个孩子的孩子页');

  await user(page, '一二三四五六七八').click();
  await look('孩子首页');
  await button(panel(page), '开始').click();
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
  await button(dialog(page), '下一颗：10以内数的认识').click();
  await look('孩子的卡片');
  await enterParent(page);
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
          fail(error.message);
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
