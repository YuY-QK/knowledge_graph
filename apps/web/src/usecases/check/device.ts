/** 预览版没有服务器，只测这台设备 */
export const LOCAL_ONLY = import.meta.env['VITE_LOCAL_ONLY'] === '1';

export function isStandalone(): boolean {
  const legacy = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return legacy || matchMedia('(display-mode: standalone)').matches;
}

/** 请求长期保存；系统不保证同意。不支持时返回 false */
export async function requestPersist(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

export function deviceInfo(): string[] {
  const ua = navigator.userAgent;
  const version = /(?:CPU (?:iPhone )?OS|Version\/)\s?(\d+[._]\d+)/.exec(ua)?.[1]?.replace('_', '.');
  // iPad 默认把自己报成 Mac，系统版本号是假的
  const disguised = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  return [
    `浏览器标识里的版本：${version ?? '没有'}${disguised ? '（iPad 伪装成 Mac，不一定等于系统版本）' : ''}`,
    `屏幕：${screen.width}×${screen.height}，像素比 ${devicePixelRatio}，页面 ${innerWidth}×${innerHeight}`,
    `浏览器标识：${ua}`,
  ];
}

/** 要在点按事件里直接调用 */
export function copyText(text: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return Promise.resolve(false);
  return navigator.clipboard.writeText(text).then(
    () => true,
    () => false,
  );
}
