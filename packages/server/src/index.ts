export { createApp, type AppDeps } from './app.ts';
export { assertBackupName } from './backup-name.ts';
export { derivePasswordHash, hashPin } from './password-hash.ts';
export type {
  BackupStore,
  CommitInput,
  CommitResult,
  Config,
  KeyStore,
  RecordMeta,
  RecordStore,
} from './ports.ts';
