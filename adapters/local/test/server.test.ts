import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLocalHandler } from '../src/server.ts';

describe('本机版请求分发', () => {
  let dir: string;
  let handler: ReturnType<typeof createLocalHandler>;
  const get = (path: string) => handler.fetch(new Request(`http://localhost${path}`));

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'kg-'));
    await mkdir(join(dir, 'web'));
    await writeFile(join(dir, 'web', 'index.html'), '首页');
    await writeFile(join(dir, 'secret.txt'), '不该读到');
    handler = createLocalHandler({ dataDir: join(dir, 'data'), webDir: join(dir, 'web'), env: {} });
  });
  afterAll(async () => {
    handler.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('接口和网页分开处理', async () => {
    expect(await (await get('/api/health')).json()).toEqual({ ok: true });
    expect((await get('/api/none')).status).toBe(404);
    expect(await (await get('/')).text()).toBe('首页');
    expect(await (await get('/some/page')).text()).toBe('首页');
    expect((await get('/missing.js')).status).toBe(404);
  });

  it('不能读网页目录以外的文件', async () => {
    const res = await get('/..%2fsecret.txt');
    expect(res.status).toBe(404);
  });
});
