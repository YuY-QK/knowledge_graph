import { mergeRecords, type LocalRecord } from './changes.ts';
import type { StoredRecord } from './records.ts';

/** 协议版本：两边对不上时先更新应用，不硬传 */
export const SYNC_VERSION = 1;
/** 一次最多发几条 */
export const SYNC_PUTS = 200;
/** 一次请求里的内容最多多少字；单独一条就超过时也照发 */
export const SYNC_TEXT = 500_000;

/** 发上去的一条。revive：家长从备份里特意找回来的，删过也写回去 */
export interface SyncPut {
  record: LocalRecord;
  revive?: true;
}

export interface SyncRequest {
  version: number;
  /** 上次看到的是哪个数据库，第一次是 null */
  epoch: string | null;
  /** 看到第几号了 */
  cursor: number;
  puts: SyncPut[];
}

export type SyncResponse =
  | { ok: true; epoch: string; cursor: number; more: boolean; now: number; records: StoredRecord[]; /** 服务端上次自动备份的时间 */ backupAt?: number | null }
  /** 服务端的数据库换过或者退回过：设备要从头对一遍，把手里的都传上去。这次什么都没写 */
  | { ok: false; reset: true; epoch: string; now: number };

/** 两份内容一样不一样，和字段的先后无关 */
export function sameRecord(a: LocalRecord, b: LocalRecord): boolean {
  const flat = ({ type, id, kid, fields, stamps, deleted }: LocalRecord) => {
    const keys = Object.keys(fields).sort();
    return JSON.stringify([type, id, kid, deleted, keys.map((key) => [key, fields[key], stamps[key]?.at, stamps[key]?.device])]);
  };
  return flat(a) === flat(b);
}

/**
 * 设备收到服务端的一条，这台设备上该变成什么样。
 * 没有待上传的改动：照服务端的来，保证各设备一样；有：先合到一起，等传上去再以服务端为准。
 */
export function receive(mine: LocalRecord | undefined, remote: StoredRecord, waiting: { revive?: true } | undefined): LocalRecord {
  const { seq: _, ...theirs } = remote;
  if (!mine || !waiting) return theirs;
  if (waiting.revive && theirs.deleted) return mine;
  return mergeRecords(mine, theirs);
}

/** 挑这一次发哪些：不超过条数和字数，至少一条 */
export function takePuts(waiting: readonly SyncPut[]): SyncPut[] {
  const taken: SyncPut[] = [];
  let size = 0;
  for (const put of waiting) {
    size += JSON.stringify(put).length;
    if (taken.length === SYNC_PUTS || (taken.length > 0 && size > SYNC_TEXT)) break;
    taken.push(put);
  }
  return taken;
}
