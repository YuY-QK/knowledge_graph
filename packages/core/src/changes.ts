import type { Json, Stamp, StoredRecord } from './records.ts';

/** 本机存的记录没有服务端的序号 */
export type LocalRecord = Omit<StoredRecord, 'seq'>;

/** 一处改动：写几个字段，或者整条删除 */
export type Change =
  | { type: string; id: string; kid: string | null; fields: Record<string, Json> }
  | { type: string; id: string; kid: string | null; deleted: true };

/** 同一个字段两边都改过：以后改的为准；时间一样时比设备编号，保证每台设备选的一样 */
const later = (a: Stamp, b: Stamp) => a.at > b.at || (a.at === b.at && a.device >= b.device);

/** 合并同一条记录的两份。结果和先后顺序无关；删除永远优先 */
export function mergeRecords(a: LocalRecord, b: LocalRecord): LocalRecord {
  if (a.deleted) return a;
  if (b.deleted) return b;
  const merged: LocalRecord = { ...a, fields: { ...a.fields }, stamps: { ...a.stamps } };
  for (const [key, stamp] of Object.entries(b.stamps)) {
    const mine = a.stamps[key];
    if (mine && later(mine, stamp)) continue;
    merged.fields[key] = b.fields[key]!;
    merged.stamps[key] = stamp;
  }
  return merged;
}

/** 把改动写到记录上，没有就新建。删除过的不会被改动救活；没有变化时返回原来的记录 */
export function applyChange(before: LocalRecord | undefined, change: Change, stamp: Stamp): LocalRecord {
  if (before?.deleted) return before;
  if ('deleted' in change) {
    // 内容当场清掉，只留编号，防止别的设备再传回来
    return { type: change.type, id: change.id, kid: change.kid, fields: {}, stamps: {}, deleted: true };
  }
  // 改的人看过原来的内容，所以一定算更晚：设备的钟往回调过，新改的也不会被旧的盖掉
  const after = (old: Stamp | undefined): Stamp => (old && old.at >= stamp.at ? { ...stamp, at: old.at + 1 } : stamp);
  const stamps = Object.fromEntries(Object.keys(change.fields).map((key) => [key, after(before?.stamps[key])]));
  return {
    type: change.type,
    id: change.id,
    kid: change.kid,
    fields: { ...before?.fields, ...change.fields },
    stamps: { ...before?.stamps, ...stamps },
    deleted: false,
  };
}
