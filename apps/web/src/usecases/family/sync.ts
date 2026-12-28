// 同步：把这台设备的改动传上去，把别的设备的拿下来。平时在后台做，不打扰
import { SYNC_PUTS, takePuts } from '@kg/core';
import { countWaiting, getMeta, readWaiting, restartSync, setMeta, storeSynced, wipe } from '../../data/family/db.ts';
import { callSync, SyncError, type SyncProblem } from '../../data/sync/api.ts';
import { LOCAL_ONLY } from '../check/device.ts';
import { onLocalChange, setClockGap, startFamily, takeSynced } from './store.ts';

export type { SyncProblem };

export interface SyncState {
  on: boolean;
  /** 怎么连的：输过家长密码，或者以前填的同步码（家里还没设家长密码） */
  by: 'password' | 'code' | null;
  busy: boolean;
  /** 还有几条没传上去 */
  waiting: number;
  /** 上次全部对好的时间 */
  at: number | null;
  problem: SyncProblem | null;
  /** 服务端上次自动备份的时间；还没有或不知道是 null */
  backupAt: number | null;
}

/** 以前填的同步码。设了家长密码以后就不留了 */
const CODE = 'syncCode';
/** 输过家长密码，凭证在 Cookie 里，网页读不到 */
const ALLOWED = 'syncAllowed';
const BACKUP = 'syncBackup';
const AT = 'syncAt';
const CLOCK = 'syncClock';
const EVERY_MS = 30_000;
const SOON_MS = 2_000;
/** 要人来处理的，不自动重试；重新连上或点“现在同步”才再试 */
const STUCK: ReadonlySet<SyncProblem> = new Set(['denied', 'off', 'weak', 'version', 'rejected', 'password', 'revoked']);

/** 用什么去同步；null 是没连。每次连上都是新的一个，用来认出“中途换过” */
type Way = { code: string | null };

let state: SyncState = { on: false, by: null, busy: false, waiting: 0, at: null, problem: null, backupAt: null };
let way: Way | null = null;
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
  if (!way) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    publish({ busy: true });
    try {
      do {
        again = false;
        if (way) await exchange(way);
      } while (again && way);
      const at = Date.now();
      await setMeta(AT, at);
      publish({ at, problem: null });
    } catch (error) {
      const problem = error instanceof SyncError ? error.problem : 'busy';
      publish({ problem });
      if (problem === 'revoked') await leaveForGood();
    } finally {
      running = undefined;
      publish({ busy: false, waiting: await countWaiting().catch(() => state.waiting) });
    }
  })();
  return running;
}

/** 一页一页地对，直到没有要传的，也没有要拿的 */
async function exchange(using: Way): Promise<void> {
  for (;;) {
    if (using !== way) return;
    const { place, puts } = await readWaiting(SYNC_PUTS);
    const sent = takePuts(puts);
    const start = Date.now();
    const answer = await callSync(using.code, { epoch: place.epoch, cursor: place.cursor, puts: sent });
    if (using !== way) return;
    // 取发出和收到的中间，抵掉路上的时间；差一两秒的不算
    const gap = Math.round(answer.now - (start + Date.now()) / 2);
    await keepClock(Math.abs(gap) > 2_000 ? gap : 0);
    if (!answer.ok) {
      await restartSync();
      continue;
    }
    const stored = await takeSynced(() => storeSynced(place, sent, answer.records, { epoch: answer.epoch, cursor: answer.cursor }));
    const waiting = await countWaiting();
    const backupAt = answer.backupAt ?? null;
    if (backupAt !== state.backupAt) await setMeta(BACKUP, backupAt);
    publish({ waiting, backupAt });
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

/** 别的设备上取消了这台的授权：清掉这里的数据，重新打开 */
async function leaveForGood(): Promise<void> {
  way = null;
  await wipe();
  location.reload();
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
  const [allowed, saved, at, gap, backupAt] = await Promise.all([
    getMeta<boolean>(ALLOWED), getMeta<string>(CODE), getMeta<number>(AT), getMeta<number>(CLOCK), getMeta<number | null>(BACKUP),
  ]).catch(() => [undefined, undefined, undefined, undefined, undefined] as const);
  clock = gap ?? 0;
  setClockGap(clock);
  // 等着读的时候已经在页面上连过了
  way ??= allowed ? { code: null } : saved ? { code: saved } : null;
  publish({ ...linked(), at: state.at ?? at ?? null, backupAt: state.backupAt ?? backupAt ?? null, waiting: await countWaiting().catch(() => 0) });
  let soon: ReturnType<typeof setTimeout> | undefined;
  onLocalChange(() => {
    if (!way) return;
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

const linked = (): Pick<SyncState, 'on' | 'by'> => ({ on: way !== null, by: way && (way.code === null ? 'password' : 'code') });

/** 以前填过的同步码，设家长密码时不用再填一次 */
export const savedCode = (): string | null => way?.code ?? null;

/** 服务端已经授权了这台设备：记下来，马上对一次。这次没对完也算连上了，后面会接着对 */
export async function linkDevice(): Promise<void> {
  await startFamily();
  await running?.catch(() => {});
  // 以前没连过，可能换了一个服务器：从头对一遍，重复的会合成一条
  if (!way) await restartSync();
  way = { code: null };
  await setMeta(ALLOWED, true);
  await setMeta(CODE, '');
  publish({ ...linked(), problem: null });
  await syncNow();
}

/** 不再同步。这台设备上的数据和服务器上的都不动 */
export async function unlinkDevice(): Promise<void> {
  way = null;
  await setMeta(ALLOWED, false);
  await setMeta(CODE, '');
  publish({ ...linked(), problem: null });
}
