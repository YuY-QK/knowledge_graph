// 事先合成好的声音包：第一次要连网下载，存在这台设备上，更新应用不用重新下载
const CACHE = 'kg-voices';
const FOLDER = `${import.meta.env.BASE_URL}voices/`;

const openCache = async (): Promise<Cache | null> => ('caches' in globalThis ? caches.open(CACHE).catch(() => null) : null);

/** 取一个声音包。size 是它该有多大，对不上就当没下好 */
export async function readPack({ file, size }: { file: string; size: number }): Promise<ArrayBuffer> {
  const url = FOLDER + file;
  const cache = await openCache();
  const saved = await (await cache?.match(url))?.arrayBuffer();
  if (saved?.byteLength === size) return saved;
  const response = await fetch(url);
  const pack = await response.arrayBuffer();
  if (!response.ok || pack.byteLength !== size) throw new Error(`voices ${file}`);
  // 存不下也能用，下次再下载
  await cache?.put(url, new Response(pack)).catch(() => {});
  return pack;
}

/** 换了新版的声音，旧的删掉 */
export async function dropOldPacks(files: readonly string[]): Promise<void> {
  const cache = await openCache();
  for (const { url } of (await cache?.keys()) ?? []) if (!files.some((file) => url.endsWith(`/${file}`))) await cache?.delete(url);
}
