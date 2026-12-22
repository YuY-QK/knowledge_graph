import { describe, expect, it } from 'vitest';
import { createApp, type AppDeps } from '../src/index.ts';

// health 和 404 不碰任何存储
const app = createApp({ config: { get: () => undefined } } as unknown as AppDeps);

describe('createApp', () => {
  it('health 返回 ok', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('未知接口返回 404 JSON', async () => {
    const res = await app.request('/api/nope', { method: 'POST' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });
});
