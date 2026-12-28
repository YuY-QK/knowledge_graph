import { Hono } from 'hono';
import { createAccessRoutes, fromElsewhere } from './access.ts';
import { createAuth } from './auth.ts';
import { createCheckRoutes } from './check.ts';
import { createDailyBackup } from './daily-backup.ts';
import { createSyncRoute } from './sync.ts';
import type { BackupStore, Config, KeyStore, RecordStore } from './ports.ts';

export interface AppDeps {
  records: RecordStore;
  backups: BackupStore;
  keys: KeyStore;
  config: Config;
  /** 当前时间（毫秒），由适配器传入 */
  now: () => number;
  /** 不能猜到的随机数，由适配器传入 */
  random: (bytes: number) => Uint8Array<ArrayBuffer>;
}

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && fromElsewhere(c)) return c.json({ error: 'forbidden' }, 403);
    await next();
  });
  app.get('/api/health', (c) => c.json({ ok: true }));
  const code = deps.config.get('SYNC_CODE')?.trim();
  const auth = createAuth({ ...deps, code });
  const backups = createDailyBackup(deps);
  // 家长密码和同步码都没设时，接口在，但什么都不给
  app.route('/api/sync', createSyncRoute(code, { ...deps, auth, backups }));
  // 临时的设备测试接口：没设 CHECK_CODE 就当不存在
  const checkCode = deps.config.get('CHECK_CODE')?.trim();
  if (checkCode) app.route('/api/check', createCheckRoutes(checkCode, deps));
  app.route('/api', createAccessRoutes(auth, backups));
  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  return app;
}
