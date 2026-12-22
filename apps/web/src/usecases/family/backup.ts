import { eraseAll, eraseKid, mergeRecords, type LocalRecord } from '@kg/core';
import { saveFile } from '../files.ts';
import { act, allRecords, familyState, localDay, replaceRecords } from './store.ts';

// 备份是逐行的 JSON：第一行写明格式、条数和校验值，后面一行一条记录
const FORMAT = 'zhishixingtu-backup';
const VERSION = 1;

const digest = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** 4 位密码不放进备份：恢复到别的设备时，用那台设备自己的 */
const kept = (record: LocalRecord) => record.type !== 'lock';

export async function writeBackup(records: readonly LocalRecord[], at: number): Promise<string> {
  const lines = records.filter(kept).map((record) => JSON.stringify(record));
  const body = lines.join('\n');
  return `${JSON.stringify({ format: FORMAT, version: VERSION, at, count: lines.length, sha256: await digest(body) })}\n${body}`;
}

export class BadBackup extends Error {}

export interface Backup {
  at: number;
  records: LocalRecord[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function readRecord(line: string): LocalRecord {
  const value: unknown = JSON.parse(line);
  if (
    !isObject(value) || typeof value['type'] !== 'string' || typeof value['id'] !== 'string' || typeof value['deleted'] !== 'boolean' ||
    !(value['kid'] === null || typeof value['kid'] === 'string') || !isObject(value['fields']) || !isObject(value['stamps']) ||
    !Object.values(value['stamps']).every((stamp) => isObject(stamp) && typeof stamp['at'] === 'number' && typeof stamp['device'] === 'string')
  ) throw new BadBackup('备份文件坏了，有内容读不出来');
  return value as unknown as LocalRecord;
}

/** 有一处对不上就不用它，免得恢复出残缺的数据 */
export async function readBackup(text: string): Promise<Backup> {
  const [first = '', ...rest] = text.replace(/\r\n/g, '\n').trimEnd().split('\n');
  try {
    const head: unknown = JSON.parse(first);
    if (!isObject(head) || head['format'] !== FORMAT) throw new BadBackup('这不是知识星图的备份文件');
    if (head['version'] !== VERSION) throw new BadBackup('这份备份是更新版本的应用存的，请先更新应用');
    if (rest.length !== head['count'] || (await digest(rest.join('\n'))) !== head['sha256']) throw new BadBackup('备份文件不完整，或者被改过，请换一份');
    return { at: Number(head['at']), records: rest.map(readRecord).filter(kept) };
  } catch (error) {
    if (error instanceof SyntaxError) throw new BadBackup('这不是知识星图的备份文件');
    throw error;
  }
}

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
  act((_, __, graph, records) => eraseAll(records, new Set([...graph.byId.values()].filter((node) => !node.custom).map((node) => node.id))));
