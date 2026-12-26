import type { StoredRecord } from '@kg/core';
import type { RecordStore } from '../src/index.ts';

/** 只够测试用的内存存储；conflicts 让接下来几次提交被拒绝 */
export function memoryStore(epoch = 'e') {
  const rows = new Map<string, StoredRecord>();
  let seq = 0;
  const state = { conflicts: 0, commits: 0 };
  const store: RecordStore = {
    readMeta: async () => ({ seq, epoch }),
    getRecords: async (keys) => keys.flatMap((k) => rows.get(`${k.type}/${k.id}`) ?? []),
    changesAfter: async (after, limit) =>
      [...rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, limit),
    commit: async ({ expectedSeq, puts }) => {
      state.commits += 1;
      if (state.conflicts > 0) {
        state.conflicts -= 1;
        return { ok: false, reason: 'conflict', seq };
      }
      if (expectedSeq !== seq) return { ok: false, reason: 'conflict', seq };
      for (const put of puts) rows.set(`${put.type}/${put.id}`, { ...put, seq: ++seq });
      return { ok: true, seq };
    },
  };
  return { store, state, rows };
}
