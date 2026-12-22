import type { Env } from './env.ts';

export { BackupStoreObject } from './backup-store-object.ts';
export { RecordStoreObject } from './record-store-object.ts';

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return env.RECORDS.getByName('family').fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
