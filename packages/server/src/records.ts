import type { LocalRecord, StoredRecord } from '@kg/core';
import type { RecordStore } from './ports.ts';

export const PAGE = 500;

/** 设备测试留下的，不是家庭数据 */
export const isCheck = ({ type }: { type: string }) => type === 'check' || type === 'check-bulk';
export const withoutSeq = ({ seq: _, ...record }: StoredRecord): LocalRecord => record;

/** 全部家庭数据 */
export async function everything(store: RecordStore): Promise<StoredRecord[]> {
  const all: StoredRecord[] = [];
  for (let after = 0; ; ) {
    const page = await store.changesAfter(after, PAGE);
    all.push(...page.filter((record) => !isCheck(record)));
    if (page.length < PAGE) return all;
    after = page.at(-1)!.seq;
  }
}
