import { eraseAll, eraseKid, mergeRecords, readBackup as read, writeBackup as write, type Backup, type LocalRecord } from '@kg/core';
import { saveFile } from '../files.ts';
import { act, allRecords, familyState, localDay, PRESET, replaceRecords } from './store.ts';

const sha256 = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** 手动下载的和服务端每天存的是同一种文件 */
export const writeBackup = (records: readonly LocalRecord[], at: number): Promise<string> => write(records, at, sha256);
export const readBackup = (text: string): Promise<Backup> => read(text, sha256);

const keyOf = ({ type, id }: LocalRecord) => `${type}/${id}`;

/** 合并两边：同一处以后改的为准。revive 时，这台设备上删掉的也按备份找回来 */
export function mergeBackup(current: ReadonlyMap<string, LocalRecord>, backup: readonly LocalRecord[], revive: boolean): LocalRecord[] {
  return backup.flatMap((record) => {
    const mine = current.get(keyOf(record));
    if (!mine || (revive && mine.deleted && !record.deleted)) return [record];
    const merged = mergeRecords(mine, record);
    return JSON.stringify(merged) === JSON.stringify(mine) ? [] : [merged];
  });
}

/** 恢复前先算出会变多少 */
export function compareBackup({ records }: Backup): { changed: number; deleted: number } {
  const current = new Map(allRecords().map((record) => [keyOf(record), record]));
  return {
    changed: mergeBackup(current, records, false).length,
    deleted: records.filter((record) => !record.deleted && current.get(keyOf(record))?.deleted).length,
  };
}

export const restoreBackup = (backup: Backup, revive: boolean) => replaceRecords((current) => mergeBackup(current, backup.records, revive));

export async function saveBackup(): Promise<'saved' | 'cancelled'> {
  const now = Date.now();
  return saveFile(`知识星图备份-${localDay(now)}.txt`, await writeBackup(allRecords(), now), 'text/plain');
}

export interface Counts {
  tasks: number;
  mistakes: number;
  explanations: number;
  events: number;
}
/** 删除前告诉家长会删多少；不传 kid 是全部 */
export function countRecords(kid?: string): Counts {
  const state = familyState();
  if (state.status !== 'ready') throw new Error('数据还没有准备好');
  const count = (list: readonly { kid: string }[]) => list.filter((one) => kid === undefined || one.kid === kid).length;
  const { tasks, mistakes, explanations, events } = state.family;
  return { tasks: count(tasks), mistakes: count(mistakes), explanations: count(explanations), events: count(events) };
}

export const removeKid = (kid: string) => act((_, __, ___, records) => eraseKid(records, kid));
export const removeEverything = () =>
  act((_, __, ___, records) => eraseAll(records, new Set(PRESET.map((node) => node.id))));
