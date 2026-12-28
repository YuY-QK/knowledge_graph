import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { SYNC_VERSION } from '@kg/core';
import { createApp, hashPin, type RecordStore } from '@kg/server';
import { describe, expect, it } from 'vitest';
import { backupStoreContract, keyStoreContract, recordStoreContract } from '@kg/server/contract';
import { backupStoreClient, recordStoreClient } from '../src/clients.ts';
import type { Env } from '../src/env.ts';
import { keyStoreOf } from '../src/key-store.ts';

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

it('KeyStore 契约：Cloudflare Durable Object', async () => {
  await runInDurableObject(bindings.RECORDS.getByName(fresh()), async (_, state) => keyStoreContract(keyStoreOf(state.storage.sql)));
});

describe('Worker 入口', () => {
  const worker = (exports as unknown as { default: Fetcher }).default;

  it('/api 请求交给 Durable Object 里的应用', async () => {
    const ok = await worker.fetch('http://localhost/api/health');
    expect(await ok.json()).toEqual({ ok: true });
    const missing = await worker.fetch('http://localhost/api/none');
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: 'not_found' });
  });

  it('连设备、同步、自动备份在 Durable Object 里走得通', async () => {
    const app = async (object: object) => (object as { app: { request: (path: string, init?: RequestInit, env?: object) => Promise<Response> } }).app;
    const stub = bindings.RECORDS.getByName(fresh());
    await runInDurableObject(stub, async (object, state) => {
      expect(await (await (await app(object)).request('/api/auth')).json()).toEqual({ code: 'off', setUp: false, device: null });
      const backups = backupStoreClient(bindings.BACKUPS, fresh());
      const real = createApp({
        records: object as unknown as RecordStore, backups, keys: keyStoreOf(state.storage.sql), now: () => Date.now(),
        random: (bytes) => crypto.getRandomValues(new Uint8Array(bytes)), config: { get: () => 'abcDEF123456' },
      });
      const send = (path: string, body: object, cookie = '') => real.request(path, { method: 'POST', headers: { cookie }, body: JSON.stringify(body) });
      const made = await send('/api/login', { code: 'abcDEF123456', name: '测试' });
      expect(made.status).toBe(200);
      const cookie = made.headers.get('set-cookie')!.split(';')[0]!;
      const record = { type: 'note', id: '1', kid: null, fields: { text: '你好' }, stamps: { text: { at: 1, device: 'a' } }, deleted: false };
      const at = { at: 1, device: 'a' };
      const lock = { type: 'lock', id: 'parent', kid: null, fields: { salt: 'aa', hash: await hashPin('2468', 'aa') }, stamps: { salt: at, hash: at }, deleted: false };
      const body = { version: SYNC_VERSION, epoch: null, cursor: 0, puts: [{ record }, { record: lock }] };
      expect((await send('/api/sync', body, cookie)).status).toBe(200);
      expect(((await (await send('/api/sync', body, cookie)).json()) as { backupAt: number }).backupAt).toBeGreaterThan(0);
      expect((await send('/api/invite', {}, cookie)).status).toBe(200);
      expect((await send('/api/join', { pin: '2468', name: '测试' })).status).toBe(200);
      expect(await backups.get((await backups.list())[0]!)).toContain('你好');
    });
  });
});
