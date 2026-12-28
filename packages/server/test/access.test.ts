import { applyChange, readBackup, SYNC_VERSION, type LocalRecord } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { keptBackups } from '../src/daily-backup.ts';
import { sha256 } from '../src/hex.ts';
import { createApp } from '../src/index.ts';
import { memoryBackups, memoryKeys, memoryStore } from './memory.ts';

const CODE = 'abcDEF123456';
const PASSWORD = '小兔子爱吃胡萝卜2026';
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
const setUp = async () => {
  const home = server();
  const pad = home.device();
  expect((await pad.call('/password', { code: CODE, password: PASSWORD, name: ' 客厅 iPad ' })).status).toBe(200);
  return { ...home, pad };
};
const make = (id: string, type = 'mistake', kid: string | null = 'k', fields: LocalRecord['fields'] = { a: 1 }): LocalRecord => applyChange(undefined, { type, id, kid, fields }, { at: 1, device: 'a' });
const gone = (id: string, type = 'mistake', kid: string | null = 'k'): LocalRecord => ({ type, id, kid, fields: {}, stamps: {}, deleted: true });

describe('家长密码和设备', () => {
  it('第一次设要同步码；设好这台就能同步，陌生人不行', async () => {
    const { device } = server();
    const pad = device();
    expect((await pad.call('/auth')).body).toEqual({ code: 'ok', setUp: false, device: null });
    expect(await pad.call('/password', { code: 'wrong', password: PASSWORD, name: '' })).toMatchObject({ status: 401, body: { error: 'wrong_code' } });
    expect(await pad.call('/password', { code: CODE, password: '太短了', name: '' })).toMatchObject({ status: 400, body: { error: 'weak_password' } });
    expect((await pad.sync()).status).toBe(401);
    const { set, body } = await pad.call('/password', { code: ` ${CODE} `, password: PASSWORD, name: ' 客厅 iPad ' });
    expect(body).toMatchObject({ ok: true, device: { name: '客厅 iPad' } });
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/Secure/i);
    expect(set).toMatch(/SameSite=Strict/i);
    expect((await pad.sync([make('1')])).status).toBe(200);
    expect((await pad.call('/auth')).body).toMatchObject({ setUp: true, device: { name: '客厅 iPad' } });
    const stranger = device();
    expect(await stranger.sync()).toMatchObject({ status: 401, body: { error: 'need_password' } });
    for (const path of ['/devices', '/backups']) expect((await stranger.call(path)).status, path).toBe(401);
    for (const path of ['/confirm', '/logout', '/devices/remove', '/backups/read']) expect((await stranger.call(path, { password: PASSWORD })).status, path).toBe(401);
    expect((await stranger.call('/auth')).body).toEqual({ code: 'ok', setUp: true, device: null });
  });
  it('设之前填同步码的设备照旧；设了以后同步码不能再拿数据，输家长密码才行', async () => {
    const { device } = server();
    const [pad, pc] = [device(), device()];
    const byCode = { 'x-sync-code': CODE };
    expect((await pc.sync([make('1')], byCode)).status).toBe(200);
    await pad.call('/password', { code: CODE, password: PASSWORD, name: 'iPad' });
    expect(await pc.sync([], byCode)).toMatchObject({ status: 401, body: { error: 'need_password' } });
    expect((await pc.call('/login', { password: PASSWORD, name: '' })).body).toMatchObject({ device: { name: '没起名字的设备' } });
    expect((await pc.sync()).body['records']).toHaveLength(1);
  });
  it('错多了越等越久，等的时候对的也不收；授权过的照样同步；同时发很多也一样', async () => {
    const { pad, device, clock } = await setUp();
    const thief = device();
    const tries = await Promise.all(Array.from({ length: 8 }, () => thief.call('/login', { password: 'guess-guess-1', name: '' })));
    expect(tries.map(({ status }) => status)).toEqual([401, 401, 401, 401, 429, 429, 429, 429]);
    expect((await thief.call('/login', { password: PASSWORD, name: '' })).body).toEqual({ error: 'locked', wait: 60_000 });
    expect((await pad.sync()).status).toBe(200);
    clock.at += 60_000;
    expect((await thief.call('/login', { password: 'guess-guess-2', name: '' })).body).toEqual({ error: 'locked', wait: 120_000 });
    clock.at += 120_000;
    expect((await thief.call('/login', { password: PASSWORD, name: '' })).status).toBe(200);
    expect((await pad.call('/confirm', { password: 'guess-guess-3' })).body).toEqual({ error: 'wrong_password' });
    expect((await pad.call('/confirm', { password: PASSWORD })).body).toEqual({ ok: true });
  });
  it('取消授权要密码；那台明确收到“取消了”，拿不到数据；别的不受影响', async () => {
    const { pad, device } = await setUp();
    const phone = device();
    await phone.call('/login', { password: PASSWORD, name: '旧手机' });
    const list = (await pad.call('/devices')).body['devices'] as { id: string; name: string; here: boolean }[];
    expect(list.map(({ name, here }) => [name, here]).sort()).toEqual([['客厅 iPad', true], ['旧手机', false]].sort());
    const { id } = list.find(({ name }) => name === '旧手机')!;
    expect((await pad.call('/devices/remove', { id, password: '不对不对不对不对不对' })).status).toBe(401);
    expect((await phone.sync()).status).toBe(200);
    expect((await pad.call('/devices/remove', { id, password: PASSWORD })).status).toBe(200);
    expect(await phone.sync([make('9')])).toMatchObject({ status: 401, body: { error: 'revoked' } });
    expect((await phone.call('/auth')).body['device']).toBe(null);
    expect((await pad.sync()).body['records']).toEqual([]);
    expect((await pad.call('/devices')).body['devices']).toHaveLength(1);
    // 编号对、凭证是编的：只说不认识，不会说“取消了”，免得有人骗设备清数据
    phone.jar.cookie = `kg-device=${id}.${'0'.repeat(64)}`;
    expect((await phone.sync()).body).toEqual({ error: 'need_password' });
  });
  it('自己退出的，凭证作废；同一台再登录，列表里只有一个它', async () => {
    const { pad } = await setUp();
    await pad.call('/login', { password: PASSWORD, name: 'iPad' });
    expect((await pad.call('/devices')).body['devices']).toHaveLength(1);
    await pad.call('/logout', {});
    expect((await pad.sync()).body).toEqual({ error: 'need_password' });
  });
  it('忘了密码：用同步码重设，已经授权的设备还能用，旧密码作废', async () => {
    const { pad, device } = await setUp();
    const pc = device();
    expect((await pc.call('/password', { code: CODE, password: '新的密码新的密码新的', name: '电脑' })).status).toBe(200);
    expect((await pad.sync()).status).toBe(200);
    expect((await device().call('/login', { password: PASSWORD, name: '' })).status).toBe(401);
  });
  it('后台去掉了同步码，授权过的照样同步，只是不能重设', async () => {
    const { keys, store, backups, clock, pad } = await setUp();
    const app = createApp({ records: store, backups: backups.store, keys, now: () => clock.at, random: (n) => new Uint8Array(n), config: { get: () => undefined } });
    const send = (path: string, body: object) => app.request(`/api${path}`, { method: 'POST', body: JSON.stringify(body), headers: { cookie: pad.jar.cookie } });
    expect((await send('/sync', { version: SYNC_VERSION, epoch: null, cursor: 0, puts: [] })).status).toBe(200);
    expect(await (await send('/password', { code: '', password: PASSWORD })).json()).toEqual({ error: 'off' });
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
  it('存着的只有校验值，没有密码和凭证', async () => {
    const { keys, pad } = await setUp();
    const saved = [...keys.rows].flat().join('\n');
    expect(saved).not.toContain(PASSWORD);
    expect(saved).not.toContain(CODE);
    expect(saved).not.toContain(pad.jar.cookie.split('.')[1]);
  });
});

describe('服务端每天自动备份', () => {
  it('每天第一次同步前存一份，存的是改之前的；没改过就不多存', async () => {
    const { pad, backups, clock } = await setUp();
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
    const { pad, backups, clock } = await setUp();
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
    const { pad, backups, clock } = await setUp();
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
  it('列出来不用密码，取回来要；没有的说没有', async () => {
    const { pad } = await setUp();
    await pad.sync([make('1')]);
    await pad.sync();
    expect((await pad.call('/backups')).body).toEqual({ at: NOW, names: ['2026-12-28.txt'] });
    expect((await pad.call('/backups/read', { name: '2026-12-28.txt', password: '不对不对不对不对不对' })).status).toBe(401);
    const { body } = await pad.call('/backups/read', { name: '2026-12-28.txt', password: PASSWORD });
    expect((await readBackup(body['text'] as string, sha256)).records).toHaveLength(1);
    expect((await pad.call('/backups/read', { name: '../x', password: PASSWORD })).status).toBe(404);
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
