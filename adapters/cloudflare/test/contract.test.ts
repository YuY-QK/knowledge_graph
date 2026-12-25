import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { backupStoreContract, recordStoreContract } from '@kg/server/contract';
import { backupStoreClient, recordStoreClient } from '../src/clients.ts';
import type { Env } from '../src/env.ts';

const bindings = env as unknown as Env;

// 每个用例用一个新名字的对象，就是一个空库
let count = 0;
const fresh = () => `test-${++count}`;

recordStoreContract('Cloudflare Durable Object', async () => ({
  store: recordStoreClient(bindings.RECORDS, fresh()),
}));

backupStoreContract('Cloudflare Durable Object', async () => ({
  store: backupStoreClient(bindings.BACKUPS, fresh()),
}));

describe('Worker 入口', () => {
  const worker = (exports as unknown as { default: Fetcher }).default;

  it('/api 请求交给 Durable Object 里的应用', async () => {
    const ok = await worker.fetch('http://localhost/api/health');
    expect(await ok.json()).toEqual({ ok: true });
    const missing = await worker.fetch('http://localhost/api/none');
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: 'not_found' });
  });
});
