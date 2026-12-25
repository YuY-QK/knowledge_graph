// 离线外壳。构建时由 precache.config.ts 填入版本号和文件清单，生成 dist/sw.js
const VERSION = "4c3da1c68e3c8751";
const FILES = ["/knowledge_graph/app/apple-touch-icon.png","/knowledge_graph/app/assets/figures-4rMwnrnf.js","/knowledge_graph/app/assets/figures-CE2P3roF.js","/knowledge_graph/app/assets/index-BGOyL6Pn.css","/knowledge_graph/app/assets/index-KOMT2fdx.js","/knowledge_graph/app/assets/pages-gucmvZ4S.js","/knowledge_graph/app/assets/phet-CRvTtSdF.js","/knowledge_graph/app/icon-192.png","/knowledge_graph/app/icon-512.png","/knowledge_graph/app/icon.svg","/knowledge_graph/app/","/knowledge_graph/app/licenses.txt","/knowledge_graph/app/manifest.webmanifest"];
// 应用所在的目录，首页按它缓存
const BASE = "/knowledge_graph/app/";
// 只清理自己这个前缀的缓存
const PREFIX = 'kg-shell-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  // 不调用 skipWaiting：新版本等页面上点了“现在更新”才接管
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  const listed = FILES.includes(url.pathname);
  // 页面跳转一律给缓存里的首页，保证页面和脚本是同一个版本
  if (request.mode === 'navigate') event.respondWith(cached(listed ? url.pathname : BASE, request));
  else if (listed) event.respondWith(cached(url.pathname, request));
});

async function cached(path, request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(path, { ignoreVary: true })) ?? fetch(request);
}

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    FILES.map(async (path) => {
      const response = await fetch(path, { cache: 'reload' });
      // 单页应用设置下，缺的文件也会返回首页；存进去就坏了，让安装失败
      const isPage = response.headers.get('content-type')?.startsWith('text/html');
      if (!response.ok || response.redirected || (path !== BASE && isPage)) throw new Error(`precache ${path}`);
      await cache.put(path, response);
    }),
  );
}
