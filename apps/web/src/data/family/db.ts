import { applyChange, type Change, type LocalRecord, type Stamp } from '@kg/core';

// 正式数据的本地库。每次改动和“待上传”标记在同一个事务里写，不会只存一半
const RECORDS = 'records';
/** 改过、还没传到服务端的记录；同步功能（M3）从这里取 */
const OUTBOX = 'outbox';
/** 只属于这台设备的设置 */
const META = 'meta';

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('kg', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(RECORDS, { keyPath: ['type', 'id'] });
      request.result.createObjectStore(OUTBOX, { keyPath: ['type', 'id'] });
      request.result.createObjectStore(META);
    };
    request.onsuccess = () => {
      const db = request.result;
      // 系统可能随时断开连接，下次用时重新打开
      db.onclose = () => (opening = undefined);
      db.onversionchange = () => {
        db.close();
        opening = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

const read = <T>(request: IDBRequest) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as T);
    request.onerror = () => reject(request.error);
  });

/** 事务真正提交成功才算完成 */
async function transact<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  const tx = (await open()).transaction(stores, mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('没有存成功'));
  });
  // 中途出错时整组撤回：不撤的话，出错之前写的那几条仍会存进去
  const working = work(tx).catch((error: unknown) => {
    try {
      tx.abort();
    } catch {
      // 事务已经自己中止了
    }
    throw error;
  });
  const [result] = await Promise.all([working, done]);
  return result;
}

export const loadRecords = (): Promise<LocalRecord[]> =>
  transact([RECORDS], 'readonly', (tx) => read(tx.objectStore(RECORDS).getAll()));

const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('kg-records') : undefined;

/** 一组改动要么全存，要么全不存；返回存好的记录。改动以库里最新的为准来合并，开着两个窗口也不会互相覆盖 */
export async function writeChanges(changes: readonly Change[], stamp: Stamp): Promise<LocalRecord[]> {
  const saved = await transact([RECORDS, OUTBOX], 'readwrite', async (tx) => {
    const records = tx.objectStore(RECORDS);
    const result: LocalRecord[] = [];
    for (const change of changes) {
      const before = await read<LocalRecord | undefined>(records.get([change.type, change.id]));
      const after = applyChange(before, change, stamp);
      result.push(after);
      if (after === before) continue;
      records.put(after);
      tx.objectStore(OUTBOX).put({ type: change.type, id: change.id });
    }
    return result;
  });
  channel?.postMessage('changed');
  return saved;
}

/** 整条写进去，一次全成或全不成；从备份恢复时用 */
export async function putRecords(list: readonly LocalRecord[]): Promise<void> {
  await transact([RECORDS, OUTBOX], 'readwrite', async (tx) => {
    for (const record of list) {
      tx.objectStore(RECORDS).put(record);
      tx.objectStore(OUTBOX).put({ type: record.type, id: record.id });
    }
  });
  channel?.postMessage('changed');
}

/** 别的窗口改了数据 */
export function onOtherWindowChange(listener: () => void): void {
  channel?.addEventListener('message', listener);
}

export const getMeta = <T>(key: string): Promise<T | undefined> =>
  transact([META], 'readonly', (tx) => read(tx.objectStore(META).get(key)));

export const setMeta = (key: string, value: unknown): Promise<void> =>
  transact([META], 'readwrite', async (tx) => {
    await read(tx.objectStore(META).put(value, key));
  });
