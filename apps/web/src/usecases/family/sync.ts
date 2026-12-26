// 同步：把这台设备的改动传上去，把别的设备的拿下来。平时在后台做，不打扰
import { SYNC_PUTS, takePuts } from '@kg/core';
import { countWaiting, getMeta, readWaiting, restartSync, setMeta, storeSynced } from '../../data/family/db.ts';
import { callSync, SyncError, type SyncProblem } from '../../data/sync/api.ts';
import { LOCAL_ONLY } from '../check/device.ts';
import { onLocalChange, setClockGap, startFamily, takeSynced } from './store.ts';

export type { SyncProblem };

export interface SyncState {
  /** 填过同步码 */
  on: boolean;
  busy: boolean;
  /** 还有几条没传上去 */
  waiting: number;
  /** 上次全部对好的时间 */
  at: number | null;
  problem: SyncProblem | null;
}

const CODE = 'syncCode';
const AT = 'syncAt';
const CLOCK = 'syncClock';
const EVERY_MS = 30_000;
const SOON_MS = 2_000;
/** 要人来处理的，不自动重试；换了同步码或点“现在同步”才再试 */
const STUCK: ReadonlySet<SyncProblem> = new Set(['denied', 'off', 'weak', 'version', 'rejected']);

let state: SyncState = { on: false, busy: false, waiting: 0, at: null, problem: null };
let code = '';
const listeners = new Set<() => void>();

export const syncState = (): SyncState => state;
/** 预览版没有服务器，不能同步 */
export const syncPossible = !LOCAL_ONLY;

export function onSyncChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(change: Partial<SyncState>): void {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

let running: Promise<void> | undefined;
let again = false;

/** 对一次。正在对的时候又来了，做完接着再对一次；不抛错，结果看 state */
export function syncNow(): Promise<void> {
  if (!code) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    publish({ busy: true });
    try {
      do {
        again = false;
        await exchange(code);
      } while (again && code);
      const at = Date.now();
      await setMeta(AT, at);
      publish({ at, problem: null });
    } catch (error) {
      publish({ problem: error instanceof SyncError ? error.problem : 'busy' });
    } finally {
      running = undefined;
      publish({ busy: false, waiting: await countWaiting().catch(() => state.waiting) });
    }
  })();
  return running;
}

/** 一页一页地对，直到没有要传的，也没有要拿的 */
async function exchange(using: string): Promise<void> {
  for (;;) {
    if (using !== code) return;
    const { place, puts } = await readWaiting(SYNC_PUTS);
    const sent = takePuts(puts);
    const start = Date.now();
    const answer = await callSync(using, { epoch: place.epoch, cursor: place.cursor, puts: sent });
    if (using !== code) return;
    // 取发出和收到的中间，抵掉路上的时间；差一两秒的不算
    const gap = Math.round(answer.now - (start + Date.now()) / 2);
    await keepClock(Math.abs(gap) > 2_000 ? gap : 0);
    if (!answer.ok) {
      await restartSync();
      continue;
    }
    const stored = await takeSynced(() => storeSynced(place, sent, answer.records, { epoch: answer.epoch, cursor: answer.cursor }));
    const waiting = await countWaiting();
    publish({ waiting });
    if (stored && !answer.more && waiting === 0) return;
  }
}

let clock = 0;
/** 钟差多少也存着：下次没联网就打开时也按它算 */
async function keepClock(gap: number): Promise<void> {
  setClockGap(gap);
  if (Math.abs(gap - clock) < 1_000) return;
  clock = gap;
  await setMeta(CLOCK, gap);
}

const visible = () => document.visibilityState === 'visible';
const quietly = () => {
  if (visible() && !(state.problem && STUCK.has(state.problem))) void syncNow();
};

let started = false;
/** 应用启动时调用一次 */
export async function startSync(): Promise<void> {
  if (started || !syncPossible) return;
  started = true;
  await startFamily();
  const [saved, at, gap] = await Promise.all([getMeta<string>(CODE), getMeta<number>(AT), getMeta<number>(CLOCK)]).catch(() => [undefined, undefined, undefined] as const);
  clock = gap ?? 0;
  setClockGap(clock);
  // 等着读的时候已经在页面上连过了
  if (!code) code = saved ?? '';
  publish({ on: code !== '', at: state.at ?? at ?? null, waiting: await countWaiting().catch(() => 0) });
  let soon: ReturnType<typeof setTimeout> | undefined;
  onLocalChange(() => {
    if (!code) return;
    clearTimeout(soon);
    soon = setTimeout(quietly, SOON_MS);
    void countWaiting().then((waiting) => publish({ waiting }), () => {});
  });
  setInterval(quietly, EVERY_MS);
  addEventListener('online', quietly);
  document.addEventListener('visibilitychange', () => {
    // 切走前把刚做的传上去：切走以后系统随时会停掉页面
    if (visible()) quietly();
    else if (state.waiting > 0 && !(state.problem && STUCK.has(state.problem))) void syncNow();
  });
  quietly();
}

/** 填同步码，马上对一次。对不上就不留这个码，返回原因 */
export async function connectSync(input: string): Promise<SyncProblem | null> {
  const next = input.trim();
  // 请求头里放不了中文和全角符号
  if (!/^[\x21-\x7e]+$/.test(next)) return 'denied';
  const before = code;
  await running?.catch(() => {});
  code = next;
  try {
    // 可能换了一个服务器：从头对一遍，重复的会合成一条
    if (!before) await restartSync();
    await syncNow();
    if (state.problem) throw new SyncError(state.problem);
    await setMeta(CODE, next);
    publish({ on: true });
    return null;
  } catch (error) {
    code = before;
    publish({ problem: null });
    return error instanceof SyncError ? error.problem : 'busy';
  }
}

/** 不再同步。这台设备上的数据和服务器上的都不动 */
export async function disconnectSync(): Promise<void> {
  await setMeta(CODE, '');
  code = '';
  publish({ on: false, problem: null });
}
