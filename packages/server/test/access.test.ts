import { applyChange, readBackup, SYNC_VERSION, type LocalRecord } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { keptBackups } from '../src/daily-backup.ts';
import { sha256 } from '../src/hex.ts';
import { createApp } from '../src/index.ts';
import { hashPin } from '../src/password-hash.ts';
import { memoryBackups, memoryKeys, memoryStore } from './memory.ts';

const CODE = 'abcDEF123456';
const PIN = '2468';
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 28, 2);

function server(code: string | undefined = CODE) {
  const memory = memoryStore();
  const backups = memoryBackups();
  const keys = memoryKeys();
  const clock = { at: NOW };
  const app = createApp({
    records: memory.store, backups: backups.store, keys, now: () => clock.at, random: (bytes) => crypto.getRandomValues(new Uint8Array(bytes)),
    config: { get: (name) => (name === 'SYNC_CODE' ? code : undefined) },
  });
  /** 一台设备：自己记着 Cookie */
  const device = () => {
    const jar = { cookie: '' };
    const call = async (path: string, body?: object, headers: Record<string, string> = {}) => {
      const response = await app.request(`https://kg.test/api${path}`, {
        ...(body && { method: 'POST', body: JSON.stringify(body) }), headers: { ...(jar.cookie && { cookie: jar.cookie }), ...headers },
      });
      const set = response.headers.get('set-cookie');
      if (set) jar.cookie = set.split(';')[0]!;
      return { status: response.status, set, body: (await response.json()) as Record<string, unknown> };
    };
    const sync = (records: LocalRecord[] = [], headers = {}) =>
      call('/sync', { version: SYNC_VERSION, epoch: null, cursor: 0, puts: records.map((record) => ({ record })) }, headers);
    return { jar, call, sync };
  };
  return { ...memory, app, backups, keys, clock, device };
}
/** 连着，但还没有数据 */
const fresh = async () => {
  const home = server();
  const pad = home.device();
  await pad.call('/login', { code: CODE, name: 'iPad' });
  return { ...home, pad };
};
/** 一台已经连着、家长密码也同步上去了的 iPad */
const setUp = async () => {
  const home = server();
  const pad = home.device();
  expect((await pad.call('/login', { code: CODE, name: ' iPad ' })).status).toBe(200);
  await pad.sync([await lockOf(PIN)]);
  return { ...home, pad };
};
const lockOf = async (pin: string) => make('parent', 'lock', null, { salt: 'aa11', hash: await hashPin(pin, 'aa11') });
const make = (id: string, type = 'mistake', kid: string | null = 'k', fields: LocalRecord['fields'] = { a: 1 }): LocalRecord => applyChange(undefined, { type, id, kid, fields }, { at: 1, device: 'a' });
const gone = (id: string, type = 'mistake', kid: string | null = 'k'): LocalRecord => ({ type, id, kid, fields: {}, stamps: {}, deleted: true });

describe('哪些设备能同步', () => {
  it('第一台用同步码连；连上就能同步，陌生人不行', async () => {
    const { device } = server();
    const pad = device();
    expect((await pad.call('/auth')).body).toEqual({ code: 'ok', setUp: false, device: null });
    expect(await pad.call('/login', { code: 'wrong', name: '' })).toMatchObject({ status: 401, body: { error: 'wrong_code' } });
    expect(await pad.sync()).toMatchObject({ status: 401, body: { error: 'not_connected' } });
    const { set, body } = await pad.call('/login', { code: ` ${CODE} `, name: ' iPad ' });
    expect(body).toMatchObject({ ok: true, device: { name: 'iPad' } });
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/Secure/i);
    expect(set).toMatch(/SameSite=Strict/i);
    expect((await pad.sync([await lockOf(PIN)])).status).toBe(200);
    expect((await pad.call('/auth')).body).toMatchObject({ setUp: true, device: { name: 'iPad' } });
    const stranger = device();
    for (const path of ['/devices', '/backups']) expect((await stranger.call(path)).status, path).toBe(401);
    for (const path of ['/invite', '/invite/stop', '/confirm', '/logout', '/devices/remove', '/backups/read']) expect((await stranger.call(path, { code: CODE, pin: PIN })).status, path).toBe(401);
    expect((await stranger.call('/auth')).body).toEqual({ code: 'ok', setUp: true, device: null });
  });
  it('旧版网页带着同步码照旧能同步', async () => {
    const { device } = await setUp();
    expect((await device().sync([make('1')], { 'x-sync-code': CODE })).status).toBe(200);
    expect((await device().sync([], { 'x-sync-code': 'wrong' })).status).toBe(401);
  });
  it('新设备用家长密码连：平时不收，连着的设备点了才收，过 10 分钟或点关上就不收', async () => {
    const { pad, device, clock } = await setUp();
    const phone = device();
    const join = (pin = PIN) => phone.call('/join', { pin, name: 'iPad' });
    expect(await join()).toMatchObject({ status: 403, body: { error: 'closed' } });
    expect((await pad.call('/invite', {})).body).toEqual({ until: NOW + 10 * 60_000 });
    clock.at += 10 * 60_000;
    expect((await join()).status).toBe(403);
    await pad.call('/invite', {});
    await pad.call('/invite/stop', {});
    expect((await join()).status).toBe(403);
    await pad.call('/invite', {});
    // 名字重了加个号码
    expect((await join()).body).toMatchObject({ ok: true, device: { name: 'iPad 2' } });
    expect((await phone.sync()).body['records']).toHaveLength(1);
  });
  it('家长密码每次只许错 5 次，错完就关上，对的也不收；同时发很多也一样', async () => {
    const { pad, device } = await setUp();
    await pad.call('/invite', {});
    const thief = device();
    const tries = await Promise.all(Array.from({ length: 7 }, (_, i) => thief.call('/join', { pin: `000${i}`, name: '' })));
    expect(tries.map(({ body }) => body['left'] ?? body['error'])).toEqual([4, 3, 2, 1, 'closed', 'closed', 'closed']);
    expect((await thief.call('/join', { pin: PIN, name: '' })).status).toBe(403);
    expect((await pad.sync()).status).toBe(200);
  });
  it('改了家长密码，新设备要用新的', async () => {
    const { pad, device } = await setUp();
    const lock = await lockOf('1357');
    await pad.sync([{ ...lock, stamps: { salt: { at: 9, device: 'a' }, hash: { at: 9, device: 'a' } } }]);
    await pad.call('/invite', {});
    expect((await device().call('/join', { pin: PIN, name: '' })).body).toEqual({ error: 'wrong_pin', left: 4 });
    expect((await device().call('/join', { pin: '1357', name: '' })).status).toBe(200);
  });
  it('同步码错多了越等越久，等的时候对的也不收；连着的照样同步', async () => {
    const { pad, device, clock } = await setUp();
    const thief = device();
    const tries = await Promise.all(Array.from({ length: 8 }, () => thief.call('/login', { code: 'guess', name: '' })));
    expect(tries.map(({ status }) => status)).toEqual([401, 401, 401, 401, 429, 429, 429, 429]);
    expect((await thief.call('/login', { code: CODE, name: '' })).body).toEqual({ error: 'locked', wait: 60_000 });
    expect((await pad.sync()).status).toBe(200);
    clock.at += 60_000;
    expect((await thief.call('/login', { code: 'guess', name: '' })).body).toEqual({ error: 'locked', wait: 120_000 });
    clock.at += 120_000;
    expect((await thief.call('/login', { code: CODE, name: '' })).status).toBe(200);
  });
  it('忘了家长密码：同步码对了才能重设', async () => {
    const { pad } = await setUp();
    expect((await pad.call('/confirm', { code: 'guess' })).body).toEqual({ error: 'wrong_code' });
    expect((await pad.call('/confirm', { code: CODE })).body).toEqual({ ok: true });
  });
  it('取消授权：那台明确收到“取消了”，拿不到数据；别的不受影响', async () => {
    const { pad, device } = await setUp();
    const phone = device();
    await phone.call('/login', { code: CODE, name: '旧手机' });
    const list = (await pad.call('/devices')).body['devices'] as { id: string; name: string; here: boolean }[];
    expect(list.map(({ name, here }) => [name, here]).sort()).toEqual([['iPad', true], ['旧手机', false]].sort());
    const { id } = list.find(({ name }) => name === '旧手机')!;
    expect((await pad.call('/devices/remove', { id })).status).toBe(200);
    expect(await phone.sync([make('9')])).toMatchObject({ status: 401, body: { error: 'revoked' } });
    expect((await phone.call('/auth')).body['device']).toBe(null);
    expect((await pad.sync()).body['records']).toHaveLength(1);
    expect((await pad.call('/devices')).body['devices']).toHaveLength(1);
    // 编号对、凭证是编的：只说不认识，不会说“取消了”，免得有人骗设备清数据
    phone.jar.cookie = `kg-device=${id}.${'0'.repeat(64)}`;
    expect((await phone.sync()).body).toEqual({ error: 'not_connected' });
  });
  it('自己退出的，凭证作废；同一台再连一次，列表里只有一个它', async () => {
    const { pad } = await setUp();
    expect((await pad.call('/login', { code: CODE, name: 'iPad' })).body).toMatchObject({ device: { name: 'iPad' } });
    expect((await pad.call('/devices')).body['devices']).toHaveLength(1);
    await pad.call('/logout', {});
    expect((await pad.sync()).body).toEqual({ error: 'not_connected' });
  });
  it('后台去掉了同步码，连着的照样同步，也能连新设备', async () => {
    const { keys, store, backups, clock, pad } = await setUp();
    const app = createApp({ records: store, backups: backups.store, keys, now: () => clock.at, random: (n) => crypto.getRandomValues(new Uint8Array(n)), config: { get: () => undefined } });
    const send = (path: string, body: object, cookie = pad.jar.cookie) => app.request(`/api${path}`, { method: 'POST', body: JSON.stringify(body), headers: { cookie } });
    expect((await send('/sync', { version: SYNC_VERSION, epoch: null, cursor: 0, puts: [] })).status).toBe(200);
    expect(await (await send('/login', { code: '' })).json()).toEqual({ error: 'off' });
    await send('/invite', {});
    expect((await send('/join', { pin: PIN }, '')).status).toBe(200);
  });
  it('常用的自动续期；别的网站发来的不收', async () => {
    const { pad, clock } = await setUp();
    expect((await pad.sync()).set).toBe(null);
    clock.at += DAY + 1;
    expect((await pad.sync()).set).toContain('kg-device=');
    expect((await pad.sync()).set).toBe(null);
    expect((await pad.sync([], { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect((await pad.sync([], { 'sec-fetch-site': 'same-origin' })).status).toBe(200);
  });
  it('存着的只有校验值，没有同步码和凭证', async () => {
    const { keys, pad } = await setUp();
    const saved = [...keys.rows].flat().join('\n');
    expect(saved).not.toContain(CODE);
    expect(saved).not.toContain(pad.jar.cookie.split('.')[1]);
  });
});

describe('服务端每天自动备份', () => {
  it('每天第一次同步前存一份，存的是改之前的；没改过就不多存', async () => {
    const { pad, backups, clock } = await fresh();
    await pad.sync();
    expect(backups.files.size).toBe(0);
    await pad.sync([make('1'), make('pin', 'lock', null)]);
    expect((await pad.sync()).body['backupAt']).toBe(NOW);
    expect([...backups.files.keys()]).toEqual(['2026-12-28.txt']);
    clock.at += DAY;
    await pad.sync([gone('1')]);
    expect([...backups.files.keys()]).toEqual(['2026-12-28.txt']);
    // 昨天那份就是误删之前的；4 位密码不在里面
    const { records } = await readBackup(backups.files.get('2026-12-28.txt')!, sha256);
    expect(records).toMatchObject([{ id: '1', deleted: false }]);
    clock.at += DAY;
    await pad.sync();
    clock.at += DAY;
    expect((await pad.sync()).body['backupAt']).toBe(clock.at);
    expect([...backups.files.keys()]).toEqual(['2026-12-28.txt', '2026-12-30.txt']);
  });
  it('存不进去不影响同步，过一会儿再试', async () => {
    const { pad, backups, clock } = await fresh();
    await pad.sync([make('1')]);
    backups.state.fail = true;
    expect(await pad.sync()).toMatchObject({ status: 200, body: { backupAt: null } });
    backups.state.fail = false;
    await pad.sync();
    expect(backups.files.size).toBe(0);
    clock.at += 10 * 60_000;
    expect((await pad.sync()).body['backupAt']).toBe(clock.at);
  });
  it('删掉孩子：以前的备份都换掉，新的里没有他；换到一半断了，下次接着换', async () => {
    const { pad, backups, clock } = await fresh();
    await pad.sync([make('k', 'kid', null, { name: '小宝' }), make('1', 'mistake', 'k', { text: '小宝写错的' })]);
    for (let i = 0; i < 3; i++) {
      await pad.sync([make(`other${i}`, 'note', null)]);
      clock.at += DAY;
    }
    expect(backups.files.size).toBe(3);
    await pad.sync();
    backups.state.fail = true;
    await pad.sync([gone('k', 'kid', null)]);
    expect([...backups.files.values()].join()).toContain('小宝');
    backups.state.fail = false;
    clock.at += 10 * 60_000;
    await pad.sync();
    expect(backups.files.size).toBe(1);
    expect([...backups.files.values()].join()).not.toContain('小宝');
  });
  it('连着的设备能列出来、取回来；没有的说没有', async () => {
    const { pad } = await fresh();
    await pad.sync([make('1')]);
    await pad.sync();
    expect((await pad.call('/backups')).body).toEqual({ at: NOW, names: ['2026-12-28.txt'] });
    const { body } = await pad.call('/backups/read', { name: '2026-12-28.txt' });
    expect((await readBackup(body['text'] as string, sha256)).records).toHaveLength(1);
    expect((await pad.call('/backups/read', { name: '../x' })).status).toBe(404);
  });
  it('一直用着，留最近 7 天和最近 4 周每周一份', () => {
    let names: string[] = [];
    for (let i = 0; i < 100; i++) names = keptBackups([...names, `${new Date(NOW + i * DAY).toISOString().slice(0, 10)}.txt`]);
    const last = Math.round((Date.parse(names.at(-1)!.slice(0, 10)) - Date.parse(names[0]!.slice(0, 10))) / DAY);
    expect(names.length).toBeGreaterThanOrEqual(9);
    expect(names.length).toBeLessThanOrEqual(11);
    expect(last).toBeGreaterThanOrEqual(21);
    expect(last).toBeLessThanOrEqual(28);
  });
});
