import { callCheck, CheckError } from '../../data/check/api.ts';
import * as db from '../../data/check/db.ts';
import { LOCAL_ONLY } from './device.ts';
import { loadCode } from './server.ts';
import type { Verdict } from './results.ts';

export type { Note } from '../../data/check/db.ts';
export const listNotes = db.listNotes;

const BATCH = 200;

/** 一次“启动”：刷新页面不变，完全关掉应用再打开才会换 */
function launchId(): string {
  let id = sessionStorage.getItem('kg-check-launch');
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('kg-check-launch', id);
  }
  return id;
}

let starting: Promise<number> | undefined;

/** 返回第一次打开的时间。上传一定在它之后，重启标记才不会漏 */
export function startCheck(): Promise<number> {
  starting ??= (async () => {
    await db.markRestarted(launchId());
    let first = await db.getMeta<number>('firstOpened');
    if (first === undefined) {
      first = Date.now();
      await db.setMeta('firstOpened', first);
    }
    return first;
  })();
  return starting;
}

export async function addNote(): Promise<void> {
  await startCheck();
  const now = Date.now();
  const time = new Date(now).toLocaleTimeString('zh-CN', { hour12: false });
  const launch = launchId();
  await db.addNote((number) => ({
    id: crypto.randomUUID(),
    text: `第 ${number} 条，${time} 记的`,
    at: now,
    uploaded: false,
    local: { offline: !navigator.onLine, launch, restarted: false, passed: false },
  }));
}

interface SyncReply {
  records: db.RemoteNote[];
  cursor: number;
  more: boolean;
}

async function sync(): Promise<void> {
  await startCheck();
  const code = await loadCode();
  if (!code) throw new CheckError('先在上面输入测试码，才能上传');
  if (!navigator.onLine) throw new CheckError('现在没网，联网后会自动上传');
  for (;;) {
    const pending = await db.pendingNotes(BATCH);
    const cursor = (await db.getMeta<number>('cursor')) ?? 0;
    const reply = await callCheck<SyncReply>('sync', code, {
      cursor,
      puts: pending.map(({ id, text, at }) => ({ id, text, at })),
    });
    await db.applySync(pending.map((note) => note.id), reply.records, reply.cursor);
    if (pending.length < BATCH && !reply.more) return;
  }
}

let queued: Promise<void> | undefined;
let chain: Promise<void> = Promise.resolve();

/** 同一时间只跑一个；跑着的时候又叫，就在后面排一次 */
export function syncNow(): Promise<void> {
  if (!queued) {
    queued = chain
      .catch(() => {})
      .then(() => {
        queued = undefined;
        return sync();
      });
    chain = queued;
  }
  return queued;
}

/** 回到前台、恢复联网、打开期间每 30 秒 */
export function onSyncTimes(run: () => void): () => void {
  const visible = () => document.visibilityState === 'visible' && run();
  document.addEventListener('visibilitychange', visible);
  window.addEventListener('online', run);
  const timer = setInterval(visible, 30_000);
  return () => {
    document.removeEventListener('visibilitychange', visible);
    window.removeEventListener('online', run);
    clearInterval(timer);
  };
}

export function offlineSteps(notes: db.Note[]) {
  const offline = notes.flatMap((note) => (note.local?.offline ? [note.local] : []));
  return {
    written: offline.length > 0,
    reread: offline.some((local) => local.restarted),
    uploaded: offline.some((local) => local.passed),
  };
}

export function offlineVerdict(notes: db.Note[]): Verdict {
  const steps = offlineSteps(notes);
  return (LOCAL_ONLY ? steps.reread : steps.uploaded) ? 'pass' : 'untested';
}
