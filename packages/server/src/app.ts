import { Hono } from 'hono';
import { createCheckRoutes } from './check.ts';
import type { BackupStore, Config, RecordStore } from './ports.ts';

export interface AppDeps {
  records: RecordStore;
  backups: BackupStore;
  config: Config;
  /** 当前时间（毫秒），由适配器传入 */
  now: () => number;
}

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ ok: true }));
  // 临时的设备测试接口：没设 CHECK_CODE 就当不存在
  const checkCode = deps.config.get('CHECK_CODE')?.trim();
  if (checkCode) app.route('/api/check', createCheckRoutes(checkCode, deps));
  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  return app;
}
