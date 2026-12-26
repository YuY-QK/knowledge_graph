// 联想图：全部主题 → 一个主题 → 一颗星 → 和它有关的星，退回上一颗，换学科；几种尺寸都看一遍
import { chromium, inspect, report } from './lib.mjs';
import { appServer, enterParent, firstRun, panel, toMap, prepare, step, asKid, user } from './app-lib.mjs';

const sizes = [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
  { width: 1920, height: 1080 },
  { width: 390, height: 800 },
];

const map = (page) => page.getByRole('group', { name: '联想图' });
const view = (page, name) => page.getByRole('group', { name: '怎么看' }).getByRole('button', { name, exact: true });
const crumbs = (page) => page.getByRole('navigation', { name: '联想图看到哪' });
const middle = (page) => page.locator('.middle').evaluate((one) => [...one.querySelectorAll('text')].map((text) => text.textContent).join(''));
/** 画好了，动画也停了 */
const settled = (page) => page.evaluate(() => Promise.all(document.getAnimations().filter((one) => one.effect.getTiming().iterations !== Infinity).map((one) => one.finished.catch(() => undefined))));
const press = async (page, target) => {
  await target.focus();
  await page.keyboard.press('Enter');
  await settled(page);
};
const star = (page, title) => map(page).locator('.nd').filter({ has: page.getByText(title, { exact: true }) });

/** 名字叠在一起、画到画面外的 */
const crowded = (page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.related .fly')].map((one) => {
      const texts = [...one.querySelectorAll('text')].map((text) => text.getBoundingClientRect());
      const [left, right] = [Math.min(...texts.map((box) => box.left)), Math.max(...texts.map((box) => box.right))];
      const [top, bottom] = [Math.min(...texts.map((box) => box.top)), Math.max(...texts.map((box) => box.bottom))];
      return { name: one.textContent, left, right, top, bottom };
    });
    const found = [];
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) found.push(`${a.name} 和 ${b.name}`);
    }));
    return found;
  });

await report('联想图检查', async (add) => {
  const app = await appServer('related');
  let browser;
  try {
    browser = await chromium.launch();
    await Promise.all(sizes.map(async (viewport) => {
      const at = `${viewport.width}：`;
      const expect = (ok, what) => ok || add(at + what);
      const page = await (await browser.newContext({ viewport })).newPage();
      await prepare(page, (problem) => add(at + problem));
      const look = async (where) => {
        for (const problem of await page.evaluate(inspect)) add(`${at}${where}：${problem}`);
        for (const problem of await crowded(page)) add(`${at}${where}：叠在一起 ${problem}`);
      };
      await page.goto(app.base);
      await firstRun(page, { name: '小宝', grade: 3, ticks: [] });

      await view(page, '联想').click();
      await settled(page);
      expect((await middle(page)).startsWith('数学'), `先看全部主题：${await middle(page)}`);
      expect((await map(page).locator('.bubble').count()) >= 25, '全部主题应该都画出来');
      await look('全部主题');

      await press(page, map(page).locator('[data-theme="面积"]'));
      expect((await middle(page)).startsWith('面积'), '没有打开主题');
      expect((await star(page, '圆的面积').count()) === 1 && (await map(page).getByText('六年级').count()) === 1, '主题里应该按年级列出全部的星');
      await look('一个主题');

      await press(page, star(page, '三角形的面积'));
      expect((await panel(page).getByRole('heading', { name: '三角形的面积' }).count()) === 1, '点星星应该打开卡片');
      expect((await middle(page)) === '三角形的面积', '点的那颗应该到中间');
      for (const name of ['要先会', '学会它就能学', '面积']) expect((await map(page).locator('.hub').filter({ hasText: name }).count()) === 1, `应该有“${name}”这一组`);
      expect((await panel(page).getByRole('button', { name: '联想', exact: true }).count()) === 0, '已经是联想图，卡片上不用再给入口');
      await look('一颗星');

      await press(page, star(page, '梯形的面积'));
      expect((await middle(page)) === '梯形的面积', '没有跳到另一颗');
      await crumbs(page).getByRole('button', { name: '上一颗：三角形的面积' }).click();
      await settled(page);
      expect((await middle(page)) === '三角形的面积', '没有退回上一颗');
      expect((await crumbs(page).getByRole('button', { name: /^上一颗/ }).count()) === 0, '退到头了就没有上一颗');
      await panel(page).getByRole('button', { name: '返回' }).click();
      expect((await middle(page)).startsWith('面积'), '关掉卡片应该回到刚才的主题');
      await crumbs(page).getByRole('button', { name: '全部主题' }).click();
      expect((await middle(page)).startsWith('数学'), '没有回到全部主题');

      // 从卡片上去看；上次怎么看的，下次打开还是这样
      await view(page, '星图').click();
      await page.locator('[data-node="mult"]').focus();
      await page.keyboard.press('Enter');
      await panel(page).getByRole('button', { name: '联想', exact: true }).click();
      expect((await middle(page)) === '2～6的乘法口诀', '从卡片点“联想”，中间应该是这颗');

      if (viewport.width === 1180) {
        // 用鼠标点得到；拖动不算点
        await settled(page);
        await star(page, '倍的认识').or(map(page).locator('.nd').nth(1)).first().click();
        expect((await middle(page)) !== '2～6的乘法口诀', '用鼠标点星星没有反应');
        const now = await middle(page);
        const box = await map(page).boundingBox();
        await page.mouse.move(box.x + 60, box.y + 60);
        await page.mouse.down();
        await page.mouse.move(box.x + 160, box.y + 120, { steps: 5 });
        await page.mouse.up();
        expect((await middle(page)) === now, '拖动不应该换中间那颗');

        // 家长连的线也在里面
        await enterParent(page);
        await view(page, '星图').click();
        await page.locator('[data-node="mult"]').focus();
        await page.keyboard.press('Enter');
        await view(page, '联想').click();
        await settled(page);
        const from = await middle(page);
        await step(page, '补').click();
        await panel(page).getByRole('button', { name: '连线', exact: true }).click();
        const dialog = page.locator('dialog[open]');
        await dialog.getByLabel('和哪个知识点连').selectOption({ label: '认识人民币' });
        await dialog.getByRole('button', { name: '连上', exact: true }).click();
        await dialog.waitFor({ state: 'detached' });
        await settled(page);
        expect((await map(page).locator('.hub').filter({ hasText: /容易弄混|家长连的/ }).count()) === 1 && (await star(page, '认识人民币').count()) === 1, `${from}：家长连的没有画出来`);
        await asKid(page, '小宝');

        await view(page, '联想').click();
        await page.reload();
        await toMap(page);
        await map(page).waitFor();
        await page.getByRole('button', { name: /数学/ }).first().click();
        await page.getByRole('menuitemradio', { name: /科学/ }).click();
        await settled(page);
        expect((await middle(page)).startsWith('科学') && (await map(page).locator('[data-theme="磁铁和指南针"]').count()) === 1, '换到科学应该看科学的主题');
        await look('科学的全部主题');
      }
    }));
  } finally {
    await browser?.close();
    await app.remove();
  }
});
