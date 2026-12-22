import type { BackupStoreObject } from './backup-store-object.ts';
import type { RecordStoreObject } from './record-store-object.ts';

export interface Env {
  RECORDS: DurableObjectNamespace<RecordStoreObject>;
  BACKUPS: DurableObjectNamespace<BackupStoreObject>;
  ASSETS: Fetcher;
}
