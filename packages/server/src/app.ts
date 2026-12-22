import { Hono } from 'hono';
import type { BackupStore, Config, RecordStore } from './ports.ts';

export interface AppDeps {
  records: RecordStore;
  backups: BackupStore;
  config: Config;
}

// deps 现在还没有接口用到，以后的授权、同步、备份从这里取
export function createApp(_deps: AppDeps): Hono {
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ ok: true }));
  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  return app;
}
