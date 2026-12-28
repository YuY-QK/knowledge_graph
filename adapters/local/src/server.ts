import { join } from 'node:path';
import { createApp } from '@kg/server';
import { FolderBackupStore } from './folder-backup-store.ts';
import { SqliteRecordStore } from './sqlite-record-store.ts';
import { serveDirectory } from './static.ts';

export interface LocalOptions {
  dataDir: string;
  webDir: string;
  env: Record<string, string | undefined>;
}

export function createLocalHandler({ dataDir, webDir, env }: LocalOptions) {
  const records = new SqliteRecordStore(join(dataDir, 'records.sqlite'));
  const api = createApp({
    records,
    keys: records.keys,
    backups: new FolderBackupStore(join(dataDir, 'backups')),
    config: { get: (name) => env[name] },
    now: () => Date.now(),
    random: (bytes) => crypto.getRandomValues(new Uint8Array(bytes)),
  });
  const web = serveDirectory(webDir);
  return {
    fetch: async (request: Request): Promise<Response> => {
      const { pathname } = new URL(request.url);
      return pathname === '/api' || pathname.startsWith('/api/') ? api.fetch(request) : web(request);
    },
    close: () => records.close(),
  };
}
