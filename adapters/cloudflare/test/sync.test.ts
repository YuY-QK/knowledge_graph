import { env } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { SYNC_VERSION, type SyncResponse } from '@kg/core';
import { createApp, type RecordStore } from '@kg/server';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env.ts';
import { keyStoreOf } from '../src/key-store.ts';

describe('同步接口用 Cloudflare 的存储', () => {
  it('一次传 200 条，分两页拿回来；没设同步码不给', async () => {
    const stub = (env as unknown as Env).RECORDS.getByName('sync-test');
    const off = await stub.fetch('http://x/api/sync', { method: 'POST', headers: { 'x-sync-code': 'abcDEF123456' }, body: '{}' });
    expect([off.status, await off.json()]).toEqual([503, { error: 'off' }]);

    await runInDurableObject(stub, async (object, state) => {
      const app = createApp({ records: object as unknown as RecordStore, backups: {} as never, keys: keyStoreOf(state.storage.sql), random: (bytes) => new Uint8Array(bytes), now: () => 1000, config: { get: (name) => (name === 'SYNC_CODE' ? 'abcDEF123456' : undefined) } });
      const call = async (body: object) =>
        (await (await app.request('/api/sync', { method: 'POST', headers: { 'x-sync-code': 'abcDEF123456' }, body: JSON.stringify({ version: SYNC_VERSION, ...body }) })).json()) as SyncResponse & { ok: true };
      const puts = (from: number) =>
        Array.from({ length: 200 }, (_, i) => ({ record: { type: 'event', id: `e${from + i}`, kid: 'k', fields: { i }, stamps: { i: { at: 1, device: 'a' } }, deleted: false } }));
      let { epoch, cursor } = await call({ epoch: null, cursor: 0, puts: puts(0) });
      expect(cursor).toBe(200);
      for (const from of [200, 400]) ({ epoch, cursor } = await call({ epoch, cursor, puts: puts(from) }));
      const first = await call({ epoch: null, cursor: 0, puts: [] });
      expect([first.records.length, first.more]).toEqual([500, true]);
      const second = await call({ epoch, cursor: first.cursor, puts: [] });
      expect([second.records.length, second.more, second.cursor]).toEqual([100, false, 600]);
    });
  });
});
