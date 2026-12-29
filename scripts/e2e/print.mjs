// 打印错题：真的做错几道，家长挑好、打印、存成文件；打印时页面上只有那份纸
import { readFileSync } from 'node:fs';
import { chromium, inspect, report } from './lib.mjs';
import { appServer, button, dialog, enterParent, finishQuiz, firstRun, openTitled, panel, prepare, startQuiz, tab } from './app-lib.mjs';

const paper = (page) => dialog(page).locator('.paper');

await report('打印错题检查', async (add) => {
  const app = await appServer('print');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
    await prepare(page, add);
    await page.addInitScript(() => {
      window.printed = [];
      window.print = () => window.printed.push(document.title);
    });
    await page.goto(app.base);
    await firstRun(page, { name: '小宝', grade: 1, ticks: ['10以内的加法'] });

    // 做错第一道，补的也错
    await openTitled(page, '10以内的加法');
    await startQuiz(page);
    const prompt = (await dialog(page).locator('.question').innerText()).trim();
    await finishQuiz(page, [0]);
    await button(dialog(page), '关闭').first().click();
    await dialog(page).waitFor({ state: 'detached' });

    await enterParent(page);
    await tab(page, '错题').click();
    await panel(page).getByLabel('哪个知识点').selectOption({ label: '10以内的加法' });
    await panel(page).getByRole('button', { name: '记下来，找根源' }).click();
    await panel(page).getByText('记下来了').waitFor();
    await panel(page).getByRole('button', { name: '打印错题' }).click();
    await dialog(page).getByRole('button', { name: '打印这 1 个' }).waitFor();

    const text = await paper(page).innerText();
    for (const part of ['小宝的错题本', '10以内的加法', '错在哪里', '上次写的：', '关键点', '例题', '练习', '答案', prompt, '当时没写是哪道题', 'CC BY-NC 4.0']) {
      expect(text.includes(part), `纸上没有“${part}”`);
    }
    expect((await paper(page).locator('.p-wrong').count()) === 3, '两道做错的和家长记的一道，应该都在');
    expect((await paper(page).locator('.p-practice > li').count()) === 4, '应该配 4 道练习');
    expect((await paper(page).locator('.p-answers').innerText()).includes('家长记的题，没有存答案'), '没有答案的要写明');

    // 换一组、不要答案、只要两道
    const practice = () => paper(page).locator('.p-practice').innerText();
    const before = await practice();
    await dialog(page).getByRole('button', { name: '换一组练习' }).click();
    expect((await practice()) !== before, '换一组练习没有换');
    const kept = await practice();
    await dialog(page).getByLabel('答案页，放在最后').uncheck();
    expect((await paper(page).locator('.p-answers').count()) === 0, '不要答案页，应该没有');
    expect((await practice()) === kept, '改别的选项，练习不应该跟着换');
    await dialog(page).getByLabel('答案页，放在最后').check();
    await dialog(page).getByRole('group', { name: '每个知识点配几道练习' }).getByRole('button', { name: '不配' }).click();
    expect((await paper(page).locator('.p-practice').count()) === 0, '选了不配，还有练习');
    await dialog(page).getByRole('group', { name: '每个知识点配几道练习' }).getByRole('button', { name: '2 道' }).click();
    await dialog(page).getByRole('checkbox', { name: /10以内的加法/ }).uncheck();
    expect(await dialog(page).getByRole('button', { name: '先勾一个' }).isDisabled(), '一个都没勾，不能打印');
    await dialog(page).getByRole('checkbox', { name: /10以内的加法/ }).check();

    await dialog(page).getByRole('button', { name: '打印这 1 个' }).click();
    const [title] = await page.evaluate(() => window.printed);
    expect(/^小宝的错题本 \d+月\d+日$/.test(title ?? ''), `打印的文件名不对：${title}`);
    expect((await page.title()) === '知识星图', '打印后标题要换回来');
    await page.emulateMedia({ media: 'print' });
    expect(!(await page.locator('#app').isVisible()) && (await page.locator('.print-root .paper').isVisible()), '打印时应该只有那份纸');
    await page.emulateMedia({ media: null });
    expect(!(await page.locator('.print-root').isVisible()), '平时看不见打印用的那份');

    const [file] = await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: '存成文件' }).click()]);
    expect(/^小宝的错题本 .+\.html$/.test(file.suggestedFilename()), `文件名不对：${file.suggestedFilename()}`);
    const alone = await (await browser.newContext({ offline: true })).newPage();
    await alone.setContent(readFileSync(await file.path(), 'utf8'));
    expect((await alone.locator('.paper').isVisible()) && (await alone.locator('.paper').evaluate((one) => getComputedStyle(one).backgroundColor)) === 'rgb(255, 255, 255)', '存下的文件没有网也应该是同样的样子');

    for (const size of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }, { width: 390, height: 800 }]) {
      await page.setViewportSize(size);
      // 纸在窗口变了以后的下一帧才缩放；一直缩不好，下面照样会报
      await page.waitForFunction(() => {
        const sheet = document.querySelector('dialog[open]');
        return sheet.scrollWidth <= sheet.clientWidth;
      }, null, { timeout: 2000 }).catch(() => {});
      for (const problem of await page.evaluate(inspect)) add(`${size.width}：${problem}`);
      const [view, sheet] = [await dialog(page).getByRole('region', { name: '印出来的样子' }).boundingBox(), await paper(page).boundingBox()];
      expect(sheet.x >= view.x - 1 && sheet.x + sheet.width <= view.x + view.width + 1, `${size.width}：预览的纸比框宽`);
    }
    await button(dialog(page), '关闭').click();
    expect((await page.locator('.print-root').count()) === 0, '关掉以后不应该留着打印用的那份');
  } finally {
    await browser?.close();
    await app.remove();
  }
});
