// 科学：顶栏换学科，星图、首页、家长那边只看这一科；换了学科记得住；科学的题能做、能点亮；
// “做”打开 PhET 的仿真实验：从 PhET 网站下载一次，直接打开选的那一页，框里不连网，下面写着出处
import { appServer, backToMap, button, dialog, enterParent, finishQuiz, firstRun, openTitled, panel, toMap, prepare, startQuiz, step, tab, asKid, user } from './app-lib.mjs';
import { chromium, inspect, report } from './lib.mjs';

const NAMES = { math: '数学', science: '科学' };
const subject = (page) => ({
  value: async () => {
    const label = await page.locator('.subject-toggle').getAttribute('aria-label');
    return Object.keys(NAMES).find((id) => label === `学科：${NAMES[id]}`);
  },
  choose: async (id) => {
    await page.locator('.subject-toggle').click();
    await page.getByRole('menuitemradio', { name: new RegExp(`^${NAMES[id]}`) }).click();
    if ((await page.getByRole('menu').count()) > 0) throw new Error('选了学科以后菜单应该收起');
  },
});
const star = (page, id) => page.locator(`[data-node="${id}"]`);
/** PhET 的网址和它下载的东西 */
const PHET = 'https://phet.colorado.edu/sims/html/';

await report('科学检查', async (add) => {
  const app = await appServer('science');
  const expect = (ok, what) => ok || add(what);
  let browser;
  try {
    browser = await chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
    // PhET 的程序里挂了 unload，Chrome 在框里不许，只在控制台说一句，不影响用
    await prepare(page, (problem) => problem.endsWith('Permissions policy violation: unload is not allowed in this document.') || add(problem));
    // 应用之外只许连 PhET 的网站，取仿真实验的网页
    const outside = [];
    page.on('response', (response) => {
      const url = response.url();
      if (!url.startsWith(app.base) && !/^(data|blob|about):/.test(url)) outside.push(url);
    });
    await page.goto(app.base);
    await firstRun(page, { name: '大宝', grade: 4, ticks: [] });
    const mathLit = await page.locator('.star-map .nd.lit').count();

    // 一开始是数学；换到科学，星图上只有科学的
    expect((await subject(page).value()) === 'math', '一开始应该是数学');
    expect((await star(page, 'p001').count()) === 1, '数学的星图上应该有 1到5各数的认识');
    await subject(page).choose('science');
    await star(page, 'sci-p128').waitFor();
    expect((await star(page, 'p001').count()) === 0, '换到科学以后不应该还有数学的知识点');
    expect((await page.locator('.star-map .nd').count()) > 100, '四年级应该看得到一到四年级科学的知识点');
    for (const problem of await page.evaluate(inspect)) add(`科学星图：${problem}`);

    // 写了知识讲解的：一栏一栏列出来，讲一讲的关键词用写好的
    await openTitled(page, '摩擦力的比较');
    await panel(page).getByRole('heading', { name: '知识讲解' }).waitFor();
    const parts = await panel(page).locator('.lesson dt').allInnerTexts();
    expect(['是什么', '和什么有关', '容易弄错'].every((title) => parts.includes(title)), `摩擦力的讲解应该有定义和影响因素：${parts.join('、')}`);
    await step(page, '讲').click();
    await panel(page).getByRole('list', { name: '关键词提示' }).getByText('接触面').waitFor();
    await button(panel(page), '返回').click();

    // 科学的题能做，做对了点亮
    await openTitled(page, '点亮小灯泡');
    expect((await step(page, '做').count()) === 1, '点亮小灯泡应该有“做”这一步');
    await startQuiz(page);
    await finishQuiz(page);
    await backToMap(page).click();
    expect((await star(page, 'sci-p128').getAttribute('class')).includes('lit'), '做对了应该点亮');

    // 做：打开 PhET 的电路实验，直接是“入门”那一页
    await step(page, '做').click();
    await button(panel(page), '打开实验').click();
    await dialog(page).getByRole('heading', { name: '用电池和导线把小灯泡点亮' }).waitFor();
    await dialog(page).getByText(/^仿真实验：PhET Interactive Simulations/).waitFor();
    const frame = await (await dialog(page).locator('iframe.lab').elementHandle()).contentFrame();
    const screens = await frame.waitForFunction(() => window.phet?.joist?.sim?.screens?.map((one) => one.nameProperty?.value ?? ''), null, { timeout: 60_000 }).then((handle) => handle.jsonValue());
    expect(screens.length === 1 && screens[0].includes('入门'), `应该直接打开入门那一页，实际是：${screens.join('、')}`);
    expect(await frame.evaluate(() => [...document.querySelectorAll('canvas, svg')].some((one) => one.getBoundingClientRect().width > 300)), '仿真实验没有画出来');
    for (const problem of await page.evaluate(inspect)) add(`仿真实验：${problem}`);
    await button(dialog(page), '关闭').click();
    const downloaded = outside.filter((url) => url.startsWith(PHET));
    expect(downloaded.length === 1 && downloaded[0].endsWith('/circuit-construction-kit-dc_zh_CN.html'), `应该只下载电路实验：${downloaded.join('、')}`);
    expect(outside.length === downloaded.length, `仿真实验连了别的网站：${outside.filter((url) => !url.startsWith(PHET)).join('、')}`);

    // 第二次打开用存下的，不再下载
    await button(panel(page), '再玩一次').click();
    await (await (await dialog(page).locator('iframe.lab').elementHandle()).contentFrame()).waitForFunction(() => window.phet?.joist?.sim, null, { timeout: 60_000 });
    await button(dialog(page), '关闭').click();
    expect(outside.length === 1, `第二次打开不应该再下载：${outside.join('、')}`);

    // 记得住：重新打开还是科学；换回数学，星星和科学的分开算
    await page.reload();
    await toMap(page);
    await star(page, 'sci-p128').waitFor();
    expect((await subject(page).value()) === 'science', '重新打开应该还是科学');
    await subject(page).choose('math');
    await star(page, 'p001').waitFor();
    expect((await page.locator('.star-map .nd.lit').count()) === mathLit, '数学的星星不应该因为做了科学的题而变');

    // 家长那边也只看这一科；设置里看得到存了几个仿真实验
    await subject(page).choose('science');
    await star(page, 'sci-p128').waitFor();
    await enterParent(page);
    await tab(page, '设置').click();
    await panel(page).getByText(/^科学的仿真实验：存了 1 个，一共 16 个/).waitFor();
    await tab(page, '内容').click();
    expect((await panel(page).getByText('点亮小灯泡', { exact: true }).count()) > 0 || (await panel(page).getByRole('searchbox').count()) > 0, '内容里应该能找到科学的知识点');

    // “孩子”页每科分开列，换了学科数字也不变；从数学这边改科学的，改的就是科学
    await tab(page, '孩子').click();
    const counts = async (name) => panel(page).locator('.card', { has: page.getByRole('heading', { name, exact: true }) }).locator('p').innerText();
    const before = [await counts('数学'), await counts('科学')];
    await subject(page).choose('math');
    expect([await counts('数学'), await counts('科学')].join() === before.join(), `换了学科，孩子页的数字变了：${before}`);
    await button(panel(page), '学到哪了：科学').click();
    await dialog(page).getByRole('heading', { name: '大宝的科学学到哪了' }).waitFor();
    await dialog(page).getByLabel('点亮小灯泡', { exact: true }).waitFor();
    await button(dialog(page), '四年级上册全选').click();
    await button(dialog(page), '存好').click();
    await dialog(page).waitFor({ state: 'detached' });
    expect((await counts('数学')) === before[0] && (await counts('科学')) !== before[1], '应该只改科学的');
    await button(panel(page), '摸底：科学').click();
    await dialog(page).getByRole('heading', { name: '大宝 · 科学摸底' }).waitFor();
    await button(dialog(page), '布置给大宝').click();
    await button(dialog(page), '知道了').click();
    expect((await subject(page).value()) === 'math', '布置科学的摸底，不应该换掉正在看的学科');
    await tab(page, '待办').click();
    expect((await panel(page).getByText(/摸底/).count()) === 0, '数学的待办里不应该有科学的摸底');
    await subject(page).choose('science');
    await panel(page).getByText(/摸底/).first().waitFor();
    await asKid(page, '大宝');
  } finally {
    await browser?.close();
    await app.remove();
  }
});
