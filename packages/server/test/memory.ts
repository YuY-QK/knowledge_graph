import type { StoredRecord } from '@kg/core';
import type { AppDeps, BackupStore, KeyStore, RecordStore } from '../src/index.ts';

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

export function memoryKeys(): KeyStore & { rows: Map<string, string> } {
  const rows = new Map<string, string>();
  return {
    rows,
    get: async (key) => rows.get(key),
    put: async (key, value) => void rows.set(key, value),
    delete: async (key) => void rows.delete(key),
    list: async (prefix) => [...rows].filter(([key]) => key.startsWith(prefix)).sort().map(([key, value]) => ({ key, value })),
  };
}

export function memoryBackups() {
  const files = new Map<string, string>();
  const state = { fail: false };
  const store: BackupStore = {
    put: async (name, body) => {
      if (state.fail) throw new Error('测试：存不进去');
      files.set(name, body);
    },
    get: async (name) => files.get(name),
    delete: async (name) => void files.delete(name),
    list: async () => [...files.keys()].sort(),
  };
  return { store, files, state };
}

/** 除了数据，其余的都用内存里的 */
export const memoryDeps = (): Pick<AppDeps, 'backups' | 'keys' | 'random'> => ({
  backups: memoryBackups().store,
  keys: memoryKeys(),
  random: (bytes) => crypto.getRandomValues(new Uint8Array(bytes)),
});
