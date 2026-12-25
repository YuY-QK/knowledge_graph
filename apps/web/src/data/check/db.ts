// 设备测试页自己的本地库，和正式数据分开，之后整块删掉

export interface Note {
  id: string;
  text: string;
  at: number;
  uploaded: boolean;
  /** 只有本机写的记录才有，用来判断离线保存是否通过 */
  local?: {
    /** 写入时没网 */
    offline: boolean;
    /** 写入时是哪一次启动 */
    launch: string;
    /** 重新启动应用后读到过 */
    restarted: boolean;
    /** 离线写入、重启后读到、之后上传成功 */
    passed: boolean;
  };
}

export type RemoteNote = Pick<Note, 'id' | 'text' | 'at'>;

const NOTES = 'notes';
const OUTBOX = 'outbox';
const META = 'meta';

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('kg-check', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(NOTES, { keyPath: 'id' });
      request.result.createObjectStore(OUTBOX, { keyPath: 'id' });
      request.result.createObjectStore(META);
    };
    request.onsuccess = () => resolve(request.result);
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

/** 在一个事务里做完，提交成功才返回；中途只能等本事务里的请求 */
async function transact<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  const db = await open();
  const tx = db.transaction([NOTES, OUTBOX, META], mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('没有存成功'));
  });
  const [result] = await Promise.all([work(tx), done]);
  return result;
}

export function getMeta<T>(key: string): Promise<T | undefined> {
  return transact('readonly', (tx) => read<T | undefined>(tx.objectStore(META).get(key)));
}

export function setMeta(key: string, value: unknown): Promise<void> {
  return transact('readwrite', async (tx) => {
    await read(tx.objectStore(META).put(value, key));
  });
}

export function listNotes(): Promise<Note[]> {
  return transact('readonly', async (tx) => {
    const notes = await read<Note[]>(tx.objectStore(NOTES).getAll());
    return notes.sort((a, b) => b.at - a.at);
  });
}

/** 记录、待上传标记和序号在同一个事务里写 */
export function addNote(build: (number: number) => Note): Promise<Note> {
  return transact('readwrite', async (tx) => {
    const number = ((await read<number | undefined>(tx.objectStore(META).get('count'))) ?? 0) + 1;
    const note = build(number);
    tx.objectStore(META).put(number, 'count');
    tx.objectStore(NOTES).add(note);
    tx.objectStore(OUTBOX).add({ id: note.id });
    return note;
  });
}

export function pendingNotes(limit: number): Promise<Note[]> {
  return transact('readonly', async (tx) => {
    const ids = await read<{ id: string }[]>(tx.objectStore(OUTBOX).getAll(null, limit));
    const notes = await Promise.all(ids.map(({ id }) => read<Note | undefined>(tx.objectStore(NOTES).get(id))));
    return notes.filter((note) => note !== undefined);
  });
}

/** 启动时调用：以前启动时写的、还没上传的记录，现在又读到了 */
export function markRestarted(launch: string): Promise<void> {
  return transact('readwrite', async (tx) => {
    const store = tx.objectStore(NOTES);
    for (const note of await read<Note[]>(store.getAll())) {
      if (note.uploaded || !note.local || note.local.launch === launch) continue;
      store.put({ ...note, local: { ...note.local, restarted: true } });
    }
  });
}

export function applySync(uploaded: string[], remote: RemoteNote[], cursor: number): Promise<void> {
  return transact('readwrite', async (tx) => {
    const store = tx.objectStore(NOTES);
    for (const id of uploaded) {
      const note = await read<Note | undefined>(store.get(id));
      if (note) {
        const local = note.local && { ...note.local, passed: note.local.offline && note.local.restarted };
        store.put({ ...note, uploaded: true, ...(local && { local }) });
      }
      tx.objectStore(OUTBOX).delete(id);
    }
    for (const { id, text, at } of remote) {
      if (!(await read(store.get(id)))) store.put({ id, text, at, uploaded: true } satisfies Note);
    }
    tx.objectStore(META).put(cursor, 'cursor');
  });
}
