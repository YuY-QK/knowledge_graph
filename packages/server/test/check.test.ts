import { describe, expect, it } from 'vitest';
import type { StoredRecord } from '@kg/core';
import { createApp, derivePasswordHash, type AppDeps, type RecordStore } from '../src/index.ts';

/** 只够测试用的内存存储；conflicts 让接下来几次提交被拒绝 */
function memoryStore() {
  const rows = new Map<string, StoredRecord>();
  let seq = 0;
  const state = { conflicts: 0, commits: 0 };
  const store: RecordStore = {
    readMeta: async () => ({ seq, epoch: 'e' }),
    getRecords: async (keys) => keys.flatMap((k) => rows.get(`${k.type}/${k.id}`) ?? []),
    changesAfter: async (after, limit) =>
      [...rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, limit),
    commit: async ({ expectedSeq, puts }) => {
      state.commits += 1;
      if (state.conflicts > 0) {
        state.conflicts -= 1;
        return { ok: false, reason: 'conflict', seq };
      }
      if (expectedSeq !== seq) return { ok: false, reason: 'conflict', seq };
      for (const put of puts) rows.set(`${put.type}/${put.id}`, { ...put, seq: ++seq });
      return { ok: true, seq };
    },
  };
  return { store, state, rows };
}

function setup(code: string | undefined = 'abc123') {
  const memory = memoryStore();
  const clock = { at: 1000 };
  const app = createApp({
    records: memory.store,
    backups: {} as AppDeps['backups'],
    config: { get: (name) => (name === 'CHECK_CODE' ? code : undefined) },
    now: () => clock.at,
  });
  const call = async (path: string, body?: unknown, sent: string | undefined = code) => {
    const res = await app.request(`/api/check/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: sent === undefined ? {} : { 'x-check-code': sent },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return { ...memory, clock, call };
}

const note = (id: string, text = id) => ({ id, text, at: 5 });

describe('设备测试接口', () => {
  it.each([undefined, '', '  '])('没设 CHECK_CODE（%j）时和不存在的路径一样', async (code) => {
    const { call } = setup(code ?? '');
    for (const [path, body] of [['ping'], ['sync', {}], ['hash', {}], ['bulk', {}], ['nope']] as const) {
      expect(await call(path, body, 'x')).toEqual({ status: 404, body: { error: 'not_found' } });
    }
  });

  it('码不对是 401，没带也是', async () => {
    const { call } = setup();
    expect((await call('ping', undefined, 'abc124')).status).toBe(401);
    expect((await call('ping', undefined, 'abc1234')).status).toBe(401);
    const { call: bare } = setup();
    expect((await bare('sync', { cursor: 0, puts: [] }, '')).status).toBe(401);
    expect(await call('ping')).toEqual({ status: 200, body: { ok: true, now: 1000 } });
  });

  it('连续错 10 次后 1 分钟内一律 429，中间对过就重新数', async () => {
    const { call, clock } = setup();
    for (let i = 0; i < 9; i++) expect((await call('ping', undefined, 'no')).status).toBe(401);
    expect((await call('ping')).status).toBe(200);
    for (let i = 0; i < 10; i++) expect((await call('ping', undefined, 'no')).status).toBe(401);
    expect((await call('ping')).status).toBe(429);
    clock.at += 59_999;
    expect((await call('ping', undefined, 'no')).status).toBe(429);
    clock.at += 1;
    expect((await call('ping')).status).toBe(200);
  });

  it('上传后能从游标之后读到，重复上传不会多一条', async () => {
    const { call, rows } = setup();
    const first = await call('sync', { cursor: 0, puts: [note('a'), note('a'), note('b')] });
    expect(first.body).toEqual({ records: [note('a'), note('b')], cursor: 2, more: false });
    const again = await call('sync', { cursor: 2, puts: [note('a'), note('b', '改过')] });
    expect(again.body).toEqual({ records: [], cursor: 2, more: false });
    expect(rows.size).toBe(2);
    expect(rows.get('check/b')!.fields['text']).toBe('b');
    // 游标超过当前序号（换过数据库）时从头给
    expect((await call('sync', { cursor: 99, puts: [] })).body['records']).toEqual([]);
  });

  it('conflict 时重读再试，5 次都不行返回 409', async () => {
    const { call, state, rows } = setup();
    state.conflicts = 4;
    expect((await call('sync', { cursor: 0, puts: [note('a')] })).status).toBe(200);
    expect(state.commits).toBe(5);
    state.conflicts = 5;
    expect((await call('sync', { cursor: 0, puts: [note('b')] })).status).toBe(409);
    expect(rows.size).toBe(1);
  });

  it('超过 200 条的返回分页给', async () => {
    const { call } = setup();
    const ids = Array.from({ length: 200 }, (_, i) => note(`n${i}`));
    await call('sync', { cursor: 0, puts: ids });
    const second = await call('sync', { cursor: 0, puts: [note('last')] });
    expect(second.body).toMatchObject({ cursor: 200, more: true });
    const rest = await call('sync', { cursor: 200, puts: [] });
    expect(rest.body).toEqual({ records: [note('last')], cursor: 201, more: false });
  });

  it.each([
    ['不是 JSON', 'x{'],
    ['没有游标', { puts: [] }],
    ['游标是负数', { cursor: -1, puts: [] }],
    ['超过 200 条', { cursor: 0, puts: Array.from({ length: 201 }, (_, i) => note(`n${i}`)) }],
    ['文字超过 200 字', { cursor: 0, puts: [note('a', '字'.repeat(201))] }],
    ['编号不合规', { cursor: 0, puts: [note('a/b', 'x')] }],
    ['时间不是数字', { cursor: 0, puts: [{ id: 'a', text: 'x', at: '1' }] }],
  ])('输入不合法返回 400：%s', async (_, body) => {
    const { call, rows } = setup();
    expect((await call('sync', body)).status).toBe(400);
    expect(rows.size).toBe(0);
  });

  it('正好 200 字可以', async () => {
    const { call } = setup();
    expect((await call('sync', { cursor: 0, puts: [note('a', '字'.repeat(200))] })).status).toBe(200);
  });

  it('bulk 写 1000 条并读回核对，重复跑还是 1000 条', async () => {
    const { call, rows, state } = setup();
    expect((await call('bulk', {})).body).toEqual({ ok: true, count: 1000 });
    state.conflicts = 1;
    expect((await call('bulk', {})).body).toEqual({ ok: true, count: 1000 });
    expect(rows.size).toBe(1000);
    // bulk 记录不会混进 sync 的结果
    expect((await call('sync', { cursor: 0, puts: [] })).body).toEqual({ records: [], cursor: 2000, more: false });
  });

  it('hash 返回耗时', async () => {
    const { call } = setup();
    expect((await call('hash', {})).body).toEqual({ ok: true, ms: 0 });
  });

  it('密码校验值：同样输入结果相同，盐不同结果不同', async () => {
    const a = await derivePasswordHash('p', new Uint8Array(16));
    expect(a).toHaveLength(32);
    expect(await derivePasswordHash('p', new Uint8Array(16))).toEqual(a);
    expect(await derivePasswordHash('p', new Uint8Array(16).fill(1))).not.toEqual(a);
  });
});
