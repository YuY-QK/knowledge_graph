import { applyChange, type Change, type LocalRecord } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { mergeBackup, readBackup, writeBackup } from '../src/usecases/family/backup.ts';

const make = (change: Partial<Change> & { id: string }, at: number, before?: LocalRecord) =>
  applyChange(before, { type: 'kid', kid: null, ...change } as Change, { at, device: 'd' });
const records = [
  make({ id: '1', fields: { name: '小\n宝', grade: 1 } }, 1),
  make({ id: '2', deleted: true }, 2),
  make({ id: 'pin', type: 'lock', fields: { hash: '密码' } }, 3),
];
const keyed = (list: LocalRecord[]) => new Map(list.map((record) => [`${record.type}/${record.id}`, record]));

describe('备份', () => {
  it('写出去再读回来一样，不带 4 位密码；换行符被改过也能读', async () => {
    const text = await writeBackup(records, 1234);
    expect(text).not.toContain('密码');
    expect(await readBackup(text)).toEqual({ at: 1234, records: records.slice(0, 2) });
    expect((await readBackup(`${text.replaceAll('\n', '\r\n')}\r\n`)).records).toHaveLength(2);
    expect((await readBackup(await writeBackup([], 1))).records).toEqual([]);
  });
  it('缺一行、改一个字、别的文件，都不用', async () => {
    const text = await writeBackup(records, 1);
    await expect(readBackup(text.split('\n').slice(0, -1).join('\n'))).rejects.toThrow('不完整');
    await expect(readBackup(text.replace('宝', '贝'))).rejects.toThrow('不完整');
    await expect(readBackup('你好')).rejects.toThrow('不是知识星图');
    await expect(readBackup('{"a":1}')).rejects.toThrow('不是知识星图');
    await expect(readBackup(text.replace('"version":1', '"version":2'))).rejects.toThrow('更新');
  });
  it('恢复：只写有变化的，后改的不会被冲掉；删掉的默认不回来，选了才找回来', () => {
    const [kid] = records as [LocalRecord];
    const renamed = make({ id: '1', fields: { name: '新名字' } }, 9, kid);
    expect(mergeBackup(keyed([]), [kid], false)).toEqual([kid]);
    expect(mergeBackup(keyed([kid]), [kid], false)).toEqual([]);
    expect(mergeBackup(keyed([renamed]), [kid], false)).toEqual([]);
    expect(mergeBackup(keyed([kid]), [renamed], false)).toEqual([renamed]);
    const gone = make({ id: '1', deleted: true }, 9, kid);
    expect(mergeBackup(keyed([gone]), [kid], false)).toEqual([]);
    expect(mergeBackup(keyed([gone]), [kid], true)).toEqual([kid]);
  });
});
