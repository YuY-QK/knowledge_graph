import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backupStoreContract, recordStoreContract } from '@kg/server/contract';
import { FolderBackupStore } from '../src/folder-backup-store.ts';
import { SqliteRecordStore } from '../src/sqlite-record-store.ts';

const tempDir = () => mkdtemp(join(tmpdir(), 'kg-'));

recordStoreContract('本机 SQLite', async () => {
  const dir = await tempDir();
  const file = join(dir, 'records.sqlite');
  let store = new SqliteRecordStore(file);
  return {
    store,
    reopen: async () => {
      store.close();
      store = new SqliteRecordStore(file);
      return store;
    },
    close: async () => {
      store.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
});

backupStoreContract('本机文件夹', async () => {
  const dir = await tempDir();
  return {
    store: new FolderBackupStore(join(dir, 'backups')),
    close: () => rm(dir, { recursive: true, force: true }),
  };
});
