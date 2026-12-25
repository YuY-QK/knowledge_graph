// 科学的仿真实验来自 PhET Interactive Simulations（科罗拉多大学博尔德分校，CC BY-NC 4.0）。
// 一个文件有几 MB，不打进应用：第一次打开时从 PhET 网站下载，存在这台设备上，以后不连网也能打开。
// 下载的是写定的版本，PhET 更新了也不会悄悄变样；换版本时旧的自动删掉

/** 不用 kg-shell- 开头：离线外壳换版本时只清自己的缓存，不会删掉这里 */
const CACHE = 'kg-phet';

export interface PhetSim {
  sim: string;
  version: string;
}

export const phetUrl = ({ sim, version }: PhetSim): string => `https://phet.colorado.edu/sims/html/${sim}/${version}/${sim}_zh_CN.html`;

/** 不是 https 打开的页面没有缓存，只能每次下载 */
const openCache = async (): Promise<Cache | null> => ('caches' in globalThis ? caches.open(CACHE).catch(() => null) : null);

/** 取出一个仿真实验的网页。存过的直接用；没存过的下载，存好再返回 */
export async function readSim(sim: PhetSim): Promise<string> {
  const url = phetUrl(sim);
  const cache = await openCache();
  const saved = await cache?.match(url);
  if (saved) return saved.text();
  // 不带这个应用的网址和登录信息
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  const text = response.ok ? await response.text() : '';
  if (!text.includes('PhET Interactive Simulations')) throw new Error(`没有下载到 ${sim}`);
  await cache?.put(url, new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8' } })).catch(() => {});
  return text;
}

/** 已经存在这台设备上的；顺便删掉不再用的旧版本 */
export async function savedSims(keep: readonly PhetSim[]): Promise<Set<string>> {
  const cache = await openCache();
  if (!cache) return new Set();
  const wanted = new Set(keep.map(phetUrl));
  const urls = (await cache.keys()).map((request) => request.url);
  await Promise.all(urls.filter((url) => !wanted.has(url)).map((url) => cache.delete(url)));
  return new Set(urls.filter((url) => wanted.has(url)));
}

/**
 * 只许用文件里自带的，不许连网（PhET 会查更新、统计打开次数，这里都拦下）。
 * 它的程序要用 eval；放在没有 allow-same-origin 的隔离框里，碰不到应用的数据
 */
const POLICY =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; ` +
  `img-src data: blob:; media-src data: blob:; font-src data:; connect-src data: blob:">`;

/**
 * 拼成放进隔离框的网页。screen 是直接打开第几页（从 1 数），不写就从首页选。
 * 隔离框的网址后面带不了参数，所以把程序里读网址参数的地方换成写好的参数：
 * yotta=false 不统计、不查更新，allowLinks=false 不显示框里点不开的链接
 */
export function phetPage(html: string, screen?: number): string {
  if (!/<head>/i.test(html)) throw new Error('不是 PhET 的网页');
  const query = `?yotta=false&allowLinks=false${screen === undefined ? '' : `&screens=${screen}`}`;
  return html.replaceAll('window.location.search', JSON.stringify(query)).replace(/<head>/i, (head) => head + POLICY);
}
