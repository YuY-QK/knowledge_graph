import { applyChange, receive, sameRecord, type Change, type LocalRecord, type Stamp, type StoredRecord, type SyncPut } from '@kg/core';

// 正式数据的本地库。每次改动和“待上传”标记在同一个事务里写，不会只存一半
const RECORDS = 'records';
/** 改过、还没传到服务端的记录 */
const OUTBOX = 'outbox';
/** 只属于这台设备的设置 */
const META = 'meta';
/** 和服务端同步到哪了 */
const PLACE = 'sync';

interface Waiting {
  type: string;
  id: string;
  /** 从备份里特意找回来的，服务端上删掉的也写回去 */
  revive?: true;
}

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

/** 记下这条等着上传；以前记的“找回来”不能丢 */
async function wait(tx: IDBTransaction, { type, id }: LocalRecord, revive = false): Promise<void> {
  const outbox = tx.objectStore(OUTBOX);
  const before = await read<Waiting | undefined>(outbox.get([type, id]));
  outbox.put({ type, id, ...((revive || before?.revive) && { revive: true }) });
}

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
      await wait(tx, after);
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
      const before = await read<LocalRecord | undefined>(tx.objectStore(RECORDS).get([record.type, record.id]));
      tx.objectStore(RECORDS).put(record);
      await wait(tx, record, before?.deleted === true && !record.deleted);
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

/** value 是 undefined 就删掉这一项 */
export const setMeta = (key: string, value: unknown): Promise<void> =>
  transact([META], 'readwrite', async (tx) => {
    const meta = tx.objectStore(META);
    await read(value === undefined ? meta.delete(key) : meta.put(value, key));
  });

/** 删掉名字以 prefix 开头的 */
export const dropMeta = (prefix: string): Promise<void> =>
  transact([META], 'readwrite', async (tx) => {
    await read(tx.objectStore(META).delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`)));
  });

/** 这台设备上的数据全部清掉：被取消授权时用 */
export const wipe = (): Promise<void> =>
  transact([RECORDS, OUTBOX, META], 'readwrite', async (tx) => {
    await Promise.all([RECORDS, OUTBOX, META].map((store) => read(tx.objectStore(store).clear())));
  });

export interface Place {
  epoch: string | null;
  cursor: number;
}
const START: Place = { epoch: null, cursor: 0 };

export const countWaiting = (): Promise<number> => transact([OUTBOX], 'readonly', (tx) => read<number>(tx.objectStore(OUTBOX).count()));

/** 等着上传的前 limit 条，和同步到哪了 */
export const readWaiting = (limit: number): Promise<{ place: Place; puts: SyncPut[] }> =>
  transact([RECORDS, OUTBOX, META], 'readonly', async (tx) => {
    const place = (await read<Place | undefined>(tx.objectStore(META).get(PLACE))) ?? START;
    const waiting = await read<Waiting[]>(tx.objectStore(OUTBOX).getAll(null, limit));
    const puts: SyncPut[] = [];
    for (const { type, id, revive } of waiting) {
      const record = await read<LocalRecord | undefined>(tx.objectStore(RECORDS).get([type, id]));
      if (record) puts.push({ record, ...(revive && { revive }) });
    }
    return { place, puts };
  });

/** 从头对一遍：手里的全部重新上传 */
export const restartSync = (): Promise<void> =>
  transact([RECORDS, OUTBOX, META], 'readwrite', async (tx) => {
    for (const record of await read<LocalRecord[]>(tx.objectStore(RECORDS).getAll())) await wait(tx, record);
    tx.objectStore(META).put(START, PLACE);
  });

/**
 * 存服务端的回复：传好的不再等着，收到的写进去，记下同步到哪了，一起成功或一起不算。
 * 返回变了的记录；这期间别的窗口已经同步过（place 对不上）就整个不要，返回 null，重来一次也不会多出东西。
 */
export async function storeSynced(asked: Place, sent: readonly SyncPut[], received: readonly StoredRecord[], next: Place): Promise<LocalRecord[] | null> {
  const changed = await transact([RECORDS, OUTBOX, META], 'readwrite', async (tx) => {
    const [records, outbox, meta] = [tx.objectStore(RECORDS), tx.objectStore(OUTBOX), tx.objectStore(META)];
    const place = (await read<Place | undefined>(meta.get(PLACE))) ?? START;
    if (place.epoch !== asked.epoch || place.cursor !== asked.cursor) return null;
    for (const { record } of sent) {
      // 传的时候又改过的，留着下次再传
      const now = await read<LocalRecord | undefined>(records.get([record.type, record.id]));
      if (now && sameRecord(now, record)) outbox.delete([record.type, record.id]);
    }
    const result: LocalRecord[] = [];
    for (const remote of received) {
      const key = [remote.type, remote.id];
      const mine = await read<LocalRecord | undefined>(records.get(key));
      const after = receive(mine, remote, await read<Waiting | undefined>(outbox.get(key)));
      if (mine && sameRecord(mine, after)) continue;
      records.put(after);
      result.push(after);
    }
    meta.put(next, PLACE);
    return result;
  });
  if (changed && changed.length > 0) channel?.postMessage('changed');
  return changed;
}
