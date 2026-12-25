import { assertBackupName, type BackupStore, type RecordStore } from '@kg/server';
import type { BackupStoreObject } from './backup-store-object.ts';
import type { RecordStoreObject } from './record-store-object.ts';

// 对象的远程方法类型和接口不完全一样（多了 RPC 的包装），在这里包一层

export function recordStoreClient(
  namespace: DurableObjectNamespace<RecordStoreObject>,
  name = 'family',
): RecordStore {
  const stub = namespace.getByName(name) as unknown as RecordStore;
  return {
    readMeta: async () => await stub.readMeta(),
    getRecords: async (keys) => await stub.getRecords(keys),
    changesAfter: async (seq, limit) => await stub.changesAfter(seq, limit),
    commit: async (input) => await stub.commit(input),
  };
}

export function backupStoreClient(
  namespace: DurableObjectNamespace<BackupStoreObject>,
  name = 'family',
): BackupStore {
  const stub = namespace.getByName(name) as unknown as BackupStore;
  // 名字先在这边查一遍，错的不用发过去
  const checked = (backup: string) => {
    assertBackupName(backup);
    return backup;
  };
  return {
    put: async (backup, body) => await stub.put(checked(backup), body),
    get: async (backup) => await stub.get(checked(backup)),
    delete: async (backup) => await stub.delete(checked(backup)),
    list: async () => await stub.list(),
  };
}
