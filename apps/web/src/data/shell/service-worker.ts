export interface ShellState {
  /** 外壳已经缓存好，断网也能打开 */
  ready: boolean;
  /** 新版本装好了，等用户确认 */
  updateAvailable: boolean;
}

const listeners = new Set<() => void>();
let waiting: ServiceWorker | null = null;
let accepted = false;

const supported = () => 'serviceWorker' in navigator;
const changed = () => listeners.forEach((listener) => listener());

export function shellState(): ShellState {
  return { ready: supported() && navigator.serviceWorker.controller !== null, updateAvailable: waiting !== null };
}

export function onShellChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 只在构建产物里注册，开发模式不注册 */
export function registerShell(): void {
  if (!import.meta.env.PROD || !supported()) return;
  const container = navigator.serviceWorker;
  container.addEventListener('controllerchange', () => {
    if (accepted) location.reload();
    else changed();
  });
  void container
    .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
    .then((registration) => {
      const look = () => {
        // 第一次安装时还没有旧版本接管页面，不算更新
        if (registration.waiting && container.controller) waiting = registration.waiting;
        changed();
      };
      look();
      registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', look));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      });
    })
    .catch(changed);
}

export function acceptUpdate(): void {
  if (!waiting) return;
  accepted = true;
  // 别的窗口已经点过更新时，这里直接刷新
  if (waiting.state === 'installed') waiting.postMessage({ type: 'skip-waiting' });
  else location.reload();
}
