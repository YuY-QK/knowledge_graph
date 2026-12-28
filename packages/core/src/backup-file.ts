import type { LocalRecord } from './changes.ts';

// 备份是逐行的 JSON：第一行写明格式、条数和校验值，后面一行一条记录
const FORMAT = 'zhishixingtu-backup';
const VERSION = 1;

/** 算校验值，十六进制；由外面传进来 */
export type Sha256 = (text: string) => Promise<string>;

/** 4 位密码不放进备份：恢复到别的设备时，用那台设备自己的 */
const kept = (record: LocalRecord) => record.type !== 'lock';

export async function writeBackup(records: readonly LocalRecord[], at: number, sha256: Sha256): Promise<string> {
  const lines = records.filter(kept).map((record) => JSON.stringify(record));
  const body = lines.join('\n');
  return `${JSON.stringify({ format: FORMAT, version: VERSION, at, count: lines.length, sha256: await sha256(body) })}\n${body}`;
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
export async function readBackup(text: string, sha256: Sha256): Promise<Backup> {
  const [first = '', ...rest] = text.replace(/\r\n/g, '\n').trimEnd().split('\n');
  try {
    const head: unknown = JSON.parse(first);
    if (!isObject(head) || head['format'] !== FORMAT) throw new BadBackup('这不是知识星图的备份文件');
    if (head['version'] !== VERSION) throw new BadBackup('这份备份是更新版本的应用存的，请先更新应用');
    if (rest.length !== head['count'] || (await sha256(rest.join('\n'))) !== head['sha256']) throw new BadBackup('备份文件不完整，或者被改过，请换一份');
    return { at: Number(head['at']), records: rest.map(readRecord).filter(kept) };
  } catch (error) {
    if (error instanceof SyntaxError) throw new BadBackup('这不是知识星图的备份文件');
    throw error;
  }
}
