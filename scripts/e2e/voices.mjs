// 合成好的声音：点了真的放出来，一句接一句；能换男声；存在设备上，断网重开也能放；没下好时用设备的声音，连上网再下
import { appServer, enterParent, firstRun, tab } from './app-lib.mjs';
import { chromium, report } from './lib.mjs';

/** 记下每次放的是哪句、多快、有没有真的往前走；设备的声音另外记 */
const watch = () => {
  window.played = [];
  window.device = [];
  speechSynthesis.speak = ({ text }) => window.device.push(text);
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const { text } = this.dataset;
    if (text !== undefined) {
      const one = { text, rate: this.playbackRate, moved: false };
      window.played.push(one);
      window.player = this;
      this.addEventListener('timeupdate', () => this.dataset.text === text && this.currentTime > 0 && (one.moved = true));
    }
    return play.call(this);
  };
};

await report('朗读声音检查', async (add) => {
  const app = await appServer('voices');
  const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const expect = (ok, what) => ok || add(what);
  try {
    const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => add(`页面报错 ${error.message}`));
    await page.addInitScript(watch);
    await context.route('**/voices/**', (route) => route.abort());
    await page.goto(app.base);
    await firstRun(page, { name: '小明', grade: 5 });
    const played = () => page.evaluate(() => window.played);
    const moved = (text) => page.waitForFunction((want) => window.played.some((one) => one.text === want && one.moved), text, { timeout: 5000 }).catch(() => add(`“${text}”没有真的放出来`));

    await enterParent(page);
    await tab(page, '设置').click();
    await page.getByText('声音没下载完').waitFor();
    await page.getByRole('button', { name: '听一听', exact: true }).click();
    expect((await page.evaluate(() => window.device)).length === 2 && (await played()).length === 0, '没下好时应该用设备的声音');

    await context.unroute('**/voices/**');
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await page.getByText('声音已经存在这台设备上').waitFor();
    await page.getByRole('button', { name: '听一听', exact: true }).click();
    await moved('你好，我们一起去看星星吧！');
    // 前一句放完，自己接着放下一句
    await moved("What's he like? He's clever and hard-working.");
    expect((await page.evaluate(() => window.device)).length === 2, '下好以后不应该再用设备的声音');

    const size = () => page.evaluate(async () => (await (await fetch(window.player.src)).arrayBuffer()).byteLength);
    await page.getByRole('button', { name: '听一听', exact: true }).click();
    const woman = await size();
    await page.getByRole('group', { name: '朗读的声音' }).getByRole('button', { name: '男声' }).click();
    const stored = () => page.evaluate(async () => (await (await caches.open('kg-voices')).keys()).length);
    for (let i = 0; i < 50 && (await stored()) < 4; i++) await page.waitForTimeout(100);
    expect((await stored()) === 4, '换成男声应该再下载两种，原来的留着');
    await page.getByText('声音已经存在这台设备上').waitFor();
    await page.getByRole('button', { name: '听一听', exact: true }).click();
    expect((await size()) !== woman, '换成男声应该换一段声音');

    // 重开：断网，下好的还在
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await enterParent(page);
    await tab(page, '设置').click();
    await page.getByText('声音已经存在这台设备上').waitFor();
    await page.getByRole('button', { name: '听一听', exact: true }).click();
    await moved('你好，我们一起去看星星吧！');
  } finally {
    await browser.close();
    await app.remove();
  }
});
