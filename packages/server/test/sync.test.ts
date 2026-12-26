import { applyChange, receive, sameRecord, SYNC_PUTS, SYNC_VERSION, takePuts, type Change, type LocalRecord, type SyncPut, type SyncRequest, type SyncResponse } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { createApp, type AppDeps } from '../src/index.ts';
import { memoryStore } from './memory.ts';

const CODE = 'abcDEF123456';
const NOW = 1_000_000_000;

function server(code: string | undefined = CODE, epoch = 'e') {
  const memory = memoryStore(epoch);
  const clock = { at: NOW };
  const app = createApp({ records: memory.store, backups: {} as AppDeps['backups'], config: { get: (name) => (name === 'SYNC_CODE' ? code : undefined) }, now: () => clock.at });
  const raw = (body: string, sent = code) => app.request('/api/sync', { method: 'POST', headers: sent === undefined ? {} : { 'x-sync-code': sent }, body });
  const send = async (request: Partial<SyncRequest>, sent?: string) => {
    const response = await raw(JSON.stringify({ version: SYNC_VERSION, epoch: null, cursor: 0, puts: [], ...request }), sent ?? code);
    return { status: response.status, body: (await response.json()) as SyncResponse & { error?: string } };
  };
  const sync = async (request: Partial<SyncRequest>) => {
    const { status, body } = await send(request);
    if (status !== 200 || !body.ok) throw new Error(`没有同步成：${status}`);
    return body;
  };
  return { ...memory, clock, raw, send, sync };
}

const make = (id: string, fields: LocalRecord['fields'], at: number, { type = 'mistake', kid = 'k' as string | null, device = 'a' } = {}): LocalRecord =>
  applyChange(undefined, { type, id, kid, fields }, { at, device });
const gone = (id: string, type = 'mistake', kid: string | null = 'k'): LocalRecord => ({ type, id, kid, fields: {}, stamps: {}, deleted: true });
const put = (...records: LocalRecord[]) => ({ puts: records.map((record) => ({ record })) });

describe('谁能同步', () => {
  it('没设同步码、太短，都不给数据', async () => {
    for (const [code, error] of [['', 'off'], ['  ', 'off'], ['abc123', 'weak_code']] as const) {
      expect(await server(code).send({})).toEqual({ status: 503, body: { error } });
    }
  });
  it('码不对、没带，都是 401；错 10 次停 1 分钟，这期间对的也不行', async () => {
    const { send, raw, clock, rows } = server();
    expect((await raw('{}', '')).status).toBe(401);
    for (let i = 0; i < 9; i++) expect((await send(put(make('1', { a: 1 }, 1)), 'x')).status).toBe(401);
    expect((await send({})).status).toBe(429);
    clock.at += 60_001;
    expect((await send({})).status).toBe(200);
    expect(rows.size).toBe(0);
  });
  it('看不懂的不写；协议版本不同，说要更新', async () => {
    const { raw, send, rows } = server();
    const record = make('1', { a: 1 }, 1);
    for (const body of ['', '[]', '{"version":1}']) expect((await raw(body)).status).toBe(400);
    const bad = [
      { cursor: -1 }, { cursor: 0.5 }, { epoch: 3 }, { puts: [{}] }, { puts: Array(SYNC_PUTS + 1).fill({ record }) }, { puts: [{ record: { ...record, type: 'check' } }] },
      { puts: [{ record: { ...record, stamps: { b: { at: 1, device: 'a' } } } }] }, { puts: [{ record: { ...record, stamps: { a: { at: 'x', device: 'a' } } } }] }, { puts: [{ record, revive: 1 }] },
    ];
    for (const request of bad) expect((await send(request as Partial<SyncRequest>)).status, JSON.stringify(request)).toBe(400);
    expect((await send({ version: 2 })).status).toBe(409);
    expect(rows.size).toBe(0);
  });
});

describe('一次同步', () => {
  it('存下改动，返回上次以后的变化；重复发不多出来', async () => {
    const { sync, state } = server();
    const one = await sync(put(make('1', { a: 1 }, 5)));
    expect(one).toMatchObject({ epoch: 'e', cursor: 1, more: false, now: NOW, records: [{ id: '1', fields: { a: 1 }, seq: 1 }] });
    expect(await sync({ epoch: 'e', cursor: 1, ...put(make('1', { a: 1 }, 5)) })).toMatchObject({ cursor: 1, records: [] });
    expect(state.commits).toBe(1);
  });
  it('同一条的不同字段都留；同一个字段后改的为准；删除为准，内容不留', async () => {
    const { sync, rows } = server();
    await sync(put(make('1', { a: 'old', b: 1 }, 5)));
    await sync(put(make('1', { a: 'new' }, 9, { device: 'b' }), make('1', { b: 0 }, 3, { device: 'c' })));
    expect(rows.get('mistake/1')!.fields).toEqual({ a: 'new', b: 1 });
    await sync(put({ ...gone('1'), fields: { a: '偷偷留着' } }));
    await sync(put(make('1', { a: '晚到' }, 99)));
    expect(rows.get('mistake/1')).toMatchObject({ deleted: true, fields: {}, stamps: {} });
  });
  it('从备份里特意找回来的，删过也写回去', async () => {
    const { sync, rows } = server();
    await sync(put(gone('1')));
    await sync({ puts: [{ record: make('1', { a: 1 }, 1), revive: true }] });
    expect(rows.get('mistake/1')).toMatchObject({ deleted: false, fields: { a: 1 } });
  });
  it('设备的钟快很多，按服务端的时间算，别人以后还改得动', async () => {
    const { sync, rows } = server();
    await sync(put(make('1', { a: '快钟' }, NOW + 9e8)));
    await sync(put(make('1', { a: '后来' }, NOW + 10, { device: 'b' })));
    expect(rows.get('mistake/1')!.fields).toEqual({ a: '后来' });
  });
  it('删掉孩子：名下的一起清，没联网的设备后来传上来的也不留；别的孩子不动', async () => {
    const { sync, rows } = server();
    const kid = (id: string) => make(id, { name: id }, 1, { type: 'kid', kid: null });
    await sync(put(kid('k'), kid('other'), make('1', { a: 1 }, 1), make('2', { a: 1 }, 1, { kid: 'other' })));
    await sync(put(gone('k', 'kid', null)));
    await sync(put(make('3', { a: 1 }, 50)));
    expect([...rows.values()].filter(({ deleted }) => !deleted).map(({ id }) => id).sort()).toEqual(['2', 'other']);
    expect(rows.get('mistake/1')!.fields).toEqual({});
    expect(rows.get('mistake/3')!.fields).toEqual({});
  });
  it('内容多就分页，设备测试的记录不给', async () => {
    const { sync, store } = server();
    await store.commit({ expectedSeq: 0, puts: Array.from({ length: 700 }, (_, i) => ({ ...make(`${i}`, { n: i }, 1), type: i < 600 ? 'check-bulk' : 'event' })) });
    const first = await sync({});
    expect(first).toMatchObject({ cursor: 500, more: true, records: [] });
    expect((await sync({ epoch: 'e', cursor: first.cursor })).records).toHaveLength(100);
  });
  it('写的时候碰上别人在写就重来；一直碰上就说忙', async () => {
    const { send, state, rows } = server();
    state.conflicts = 2;
    expect((await send(put(make('1', { a: 1 }, 1)))).status).toBe(200);
    state.conflicts = 99;
    expect((await send(put(make('2', { a: 1 }, 1)))).status).toBe(503);
    expect(rows.size).toBe(1);
  });
  it('数据库换过、退回过，让设备从头来，这次不写', async () => {
    const { sync, send, rows } = server();
    await sync(put(make('1', { a: 1 }, 1)));
    for (const request of [{ epoch: '以前的', cursor: 1 }, { epoch: 'e', cursor: 9 }]) {
      expect((await send({ ...request, ...put(make('2', { a: 1 }, 1)) })).body).toEqual({ ok: false, reset: true, epoch: 'e', now: NOW });
    }
    expect(rows.size).toBe(1);
  });
});

/** 一台设备，做法和网页的 data/family/db.ts、usecases/family/sync.ts 一样 */
function device(name: string) {
  const records = new Map<string, LocalRecord>();
  const waiting = new Map<string, { revive?: true }>();
  let place = { epoch: null as string | null, cursor: 0 };
  const key = ({ type, id }: { type: string; id: string }) => `${type}/${id}`;
  return {
    records,
    waiting,
    change(change: Change, at: number) {
      const before = records.get(key(change));
      const after = applyChange(before, change, { at, device: name });
      if (after === before) return;
      records.set(key(change), after);
      waiting.set(key(change), waiting.get(key(change)) ?? {});
    },
    /** lost：服务端收到了，但回复在路上丢了。during：请求在路上时又改了 */
    async sync(to: ReturnType<typeof server>, { lost = false, during = () => {} } = {}) {
      for (;;) {
        const sent = takePuts([...waiting].map(([one, flags]): SyncPut => ({ record: records.get(one)!, ...flags })));
        const { body } = await to.send({ ...place, puts: sent });
        during();
        during = () => {};
        if (lost) return;
        if (!body.ok) {
          for (const one of records.keys()) waiting.set(one, waiting.get(one) ?? {});
          place = { epoch: null, cursor: 0 };
          continue;
        }
        for (const { record } of sent) if (sameRecord(records.get(key(record))!, record)) waiting.delete(key(record));
        for (const remote of body.records) records.set(key(remote), receive(records.get(key(remote)), remote, waiting.get(key(remote))));
        place = { epoch: body.epoch, cursor: body.cursor };
        if (!body.more && waiting.size === 0) return;
      }
    },
  };
}
/** 可以重来的随机数 */
function random(seed: number) {
  return (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
}
const contents = (records: Iterable<LocalRecord>) => [...records].map((one) => JSON.stringify([one.type, one.id, one.kid, one.deleted, Object.entries(one.fields).sort()])).sort();

describe('几台设备', () => {
  it('随便怎么改、怎么断、先后怎么乱，最后每台都一样，只增的学习记录一条不少', async () => {
    for (let seed = 1; seed <= 150; seed++) {
      const pick = random(seed);
      let to = server();
      const devices = ['a', 'b', 'c'].map(device);
      // 每台的钟都不准
      const clocks = devices.map(() => pick(200_000) - 100_000);
      let events = 0;
      for (let step = 0; step < 60; step++) {
        to.clock.at += pick(5_000);
        const i = pick(3);
        const one = devices[i]!;
        const at = to.clock.at + clocks[i]!;
        const edit = () => {
          const id = `r${pick(6)}`;
          if (pick(12) === 0) one.change({ type: 'mistake', id, kid: 'k', deleted: true }, at);
          else one.change({ type: 'mistake', id, kid: 'k', fields: { [`f${pick(3)}`]: step } }, at);
        };
        const what = pick(10);
        if (what < 5) edit();
        else if (what < 7) one.change({ type: 'event', id: `e${events++}`, kid: 'k', fields: { step } }, at);
        else if (what === 7) await one.sync(to, { lost: true });
        else await one.sync(to, pick(2) ? { during: edit } : {});
        // 中途换过一次空的服务器
        if (step === 40 && seed % 5 === 0) to = Object.assign(server(CODE, `new${seed}`), { clock: to.clock });
      }
      for (let round = 0; round < 2; round++) for (const one of devices) await one.sync(to);
      const [first, ...others] = devices.map(({ records }) => contents(records.values()));
      for (const other of others) expect(other, `第 ${seed} 组`).toEqual(first);
      expect(contents(to.rows.values()), `第 ${seed} 组`).toEqual(first);
      expect(devices.map(({ records }) => [...records.values()].filter(({ type }) => type === 'event').length), `第 ${seed} 组`).toEqual([events, events, events]);
    }
    // 150 组，电脑忙的时候会超过默认的 5 秒
  }, 30_000);
});
