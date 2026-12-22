import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createLocalHandler } from './server.ts';

const fromRepo = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

const handler = createLocalHandler({
  dataDir: process.env['DATA_DIR'] ?? fromRepo('.data'),
  webDir: process.env['WEB_DIR'] ?? fromRepo('apps/web/dist'),
  env: process.env,
});

serve(
  {
    fetch: handler.fetch,
    port: Number(process.env['PORT'] ?? 8787),
    hostname: process.env['HOST'] ?? '127.0.0.1',
  },
  (info) => console.log(`本机版已启动：http://${info.address}:${info.port}`),
);
