import type { Change, LocalRecord } from '@kg/core';

const keyOf = ({ type, id }: { type: string; id: string }) => `${type}/${id}`;

/** 记录里提到的编号：做题记录的知识点、要先会的知识点这些。别的文字混进来不要紧，不会和编号一样 */
const mentions = (record: LocalRecord): string[] =>
  Object.values(record.fields).flatMap((value) => (Array.isArray(value) ? value : [value])).filter((value) => typeof value === 'string');

export interface Amount {
  nodes: number;
  questions: number;
}

/**
 * 撤销 at 那一次录入要写的改动。
 * 后来又改过的、别的记录用到的（孩子做过、布置过、别的知识点要先会它）留着不动，免得把录入以后的事也抹掉。
 */
export function planUndo(undo: readonly Change[], at: number, records: Iterable<LocalRecord>): { changes: Change[]; kept: Amount } {
  const all = new Map([...records].filter((record) => !record.deleted).map((record) => [keyOf(record), record]));
  const left = undo.filter((change) => all.has(keyOf(change)));
  const ours = new Set(left.map(keyOf));
  const kept = new Set([...ours].filter((key) => Object.values(all.get(key)!.stamps).some((stamp) => stamp.at > at)));
  const used = new Set([...all].filter(([key]) => !ours.has(key) || kept.has(key)).flatMap(([, record]) => mentions(record)));
  // 留下的知识点，它的题和它要先会的也得留着，一层一层找下去
  for (let before = -1; before !== kept.size; ) {
    before = kept.size;
    for (const change of left) {
      const key = keyOf(change);
      if (kept.has(key) || !('deleted' in change)) continue;
      const record = all.get(key)!;
      const node = record.fields['node'];
      if (!used.has(change.id) && !(change.type === 'question' && typeof node === 'string' && kept.has(keyOf({ type: 'node', id: node })))) continue;
      kept.add(key);
      for (const id of mentions(record)) used.add(id);
    }
  }
  const count = (type: string) => left.filter((change) => change.type === type && kept.has(keyOf(change))).length;
  return { changes: left.filter((change) => !kept.has(keyOf(change))), kept: { nodes: count('node'), questions: count('question') } };
}

/** 如“3 个知识点、12 道题” */
export const amountText = ({ nodes, questions }: Amount): string =>
  [nodes > 0 && `${nodes} 个知识点`, questions > 0 && `${questions} 道题`].filter(Boolean).join('、');
