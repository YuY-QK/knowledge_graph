import type { Json, Stamp, StoredRecord } from './records.ts';

/** 本机存的记录没有服务端的序号 */
export type LocalRecord = Omit<StoredRecord, 'seq'>;

/** 一处改动：写几个字段，或者整条删除 */
export type Change =
  | { type: string; id: string; kid: string | null; fields: Record<string, Json> }
  | { type: string; id: string; kid: string | null; deleted: true };

/** 把改动写到记录上，没有就新建。删除过的不会被改动救活；没有变化时返回原来的记录 */
export function applyChange(before: LocalRecord | undefined, change: Change, stamp: Stamp): LocalRecord {
  if (before?.deleted) return before;
  if ('deleted' in change) {
    // 内容当场清掉，只留编号，防止别的设备再传回来
    return { type: change.type, id: change.id, kid: change.kid, fields: {}, stamps: {}, deleted: true };
  }
  const stamps = Object.fromEntries(Object.keys(change.fields).map((key) => [key, stamp]));
  return {
    type: change.type,
    id: change.id,
    kid: change.kid,
    fields: { ...before?.fields, ...change.fields },
    stamps: { ...before?.stamps, ...stamps },
    deleted: false,
  };
}
