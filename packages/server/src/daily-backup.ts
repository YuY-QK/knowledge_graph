// 服务端每天自动备份。不用定时任务：每天第一次同步之前，先把当时的数据存一份；没有人同步，数据就没有变，不用备份
import { writeBackup } from '@kg/core';
import { sha256 } from './hex.ts';
import type { BackupStore, KeyStore, RecordStore } from './ports.ts';
import { everything, withoutSeq } from './records.ts';

const DAYS = 7;
const WEEKS = 4;
const DAY_MS = 86_400_000;
/** 没存成功，隔这么久再试，不要每次同步都试 */
const RETRY_MS = 10 * 60_000;
/** 按北京时间算哪一天，免得早上八点才换日期 */
const ZONE_MS = 8 * 3_600_000;

const STATE = 'backup';
/** 刚删掉了孩子：旧备份里还有他，要换掉。先记下来，中途断了下次接着做 */
const PURGE = 'backup-purge';

const dayOf = (at: number) => new Date(at + ZONE_MS).toISOString().slice(0, 10);
const nameOf = (at: number) => `${dayOf(at)}.txt`;
/** 1970-01-01 是星期四，加 3 天让一周从星期一开始 */
const weekOf = (name: string) => Math.floor((Date.parse(name.slice(0, 10)) / DAY_MS + 3) / 7);

/** 留哪些：最近 7 份，加上最近 4 周每周最早的一份 */
export function keptBackups(names: readonly string[]): string[] {
  const sorted = [...names].sort();
  const first = new Map<number, string>();
  for (const name of sorted) if (!first.has(weekOf(name))) first.set(weekOf(name), name);
  const kept = new Set([...sorted.slice(-DAYS), ...[...first.values()].slice(-WEEKS)]);
  return sorted.filter((name) => kept.has(name));
}

export interface BackupDeps {
  records: RecordStore;
  backups: BackupStore;
  keys: KeyStore;
  now: () => number;
}

export type DailyBackup = ReturnType<typeof createDailyBackup>;

export function createDailyBackup({ records, backups, keys, now }: BackupDeps) {
  let retryAt = 0;
  let running: Promise<void> | undefined;

  const state = async () => JSON.parse((await keys.get(STATE)) ?? '{"at":null,"seq":0}') as { at: number | null; seq: number };

  async function save(purge: boolean): Promise<void> {
    const { seq } = await records.readMeta();
    const at = now();
    const last = await state();
    // 还没有数据：不算存过，等有了马上存第一份
    if (seq === 0 && last.at === null) return;
    const names = await backups.list();
    // 上次备份以后没有改过，就不用再存一份一样的
    if (purge || (seq > 0 && (seq !== last.seq || names.length === 0))) {
      await backups.put(nameOf(at), await writeBackup((await everything(records)).map(withoutSeq), at, sha256));
    }
    const all = await backups.list();
    const kept = new Set(purge ? [nameOf(at)] : keptBackups(all));
    for (const name of all) if (!kept.has(name)) await backups.delete(name);
    await keys.put(STATE, JSON.stringify({ at, seq }));
    if (purge) await keys.delete(PURGE);
  }

  /** 该存就存一份。存不成不影响同步，过一会儿再试 */
  async function run(): Promise<void> {
    if (running) return running;
    if (now() < retryAt) return;
    running = (async () => {
      try {
        const purge = (await keys.get(PURGE)) !== undefined;
        const { at } = await state();
        if (purge || at === null || dayOf(at) !== dayOf(now())) await save(purge);
      } catch {
        retryAt = now() + RETRY_MS;
      } finally {
        running = undefined;
      }
    })();
    return running;
  }

  return {
    run,
    /** 要删掉孩子了：以前的备份都要换掉 */
    expire: () => keys.put(PURGE, '1'),
    /** 上次成功的时间，一次都没有是 null */
    lastAt: async () => (await state()).at,
    /** 新的在前 */
    list: async () => (await backups.list()).reverse(),
    read: async (name: string) => ((await backups.list()).includes(name) ? backups.get(name) : undefined),
  };
}
