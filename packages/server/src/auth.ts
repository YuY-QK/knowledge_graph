// 家长密码和设备授权。规则见技术设计 7.2、7.3 和 ADR 004
import { bytes, hex, sha256 } from './hex.ts';
import { derivePasswordHash } from './password-hash.ts';
import type { KeyStore } from './ports.ts';
import { sameText } from './same-text.ts';

export const MIN_PASSWORD = 10;
const MAX_PASSWORD = 200;
/** 太短的同步码猜得出来，当作没设好 */
export const MIN_CODE = 12;
const MAX_NAME = 20;
/** 错几次以后开始要等；之后每错一次，等的时间翻倍 */
const FREE_TRIES = 5;
const WAIT_MS = 60_000;
const MAX_WAIT_MS = 15 * 60_000;
/** 隔多久更新一次“上次使用” */
const SEEN_MS = 10 * 60_000;
/** 隔多久给凭证续期 */
const RENEW_MS = 86_400_000;

const PASSWORD = 'password';
const TRIES = 'tries';
const DEVICE = 'device:';

export interface AuthDeps {
  keys: KeyStore;
  now: () => number;
  random: (bytes: number) => Uint8Array<ArrayBuffer>;
  /** 后台设的同步码：第一次设家长密码、忘了家长密码时用 */
  code: string | undefined;
}

interface DeviceRow {
  name: string;
  /** 凭证的校验值；凭证本身不存 */
  hash: string;
  addedAt: number;
  seenAt: number;
  renewedAt: number;
  /** 取消授权以后留着，好明确告诉那台设备清掉数据 */
  revoked?: true;
}

export interface DeviceInfo {
  id: string;
  name: string;
  addedAt: number;
  seenAt: number;
}

export type Who = { state: 'ok'; id: string; name: string; renew: boolean } | { state: 'none' } | { state: 'revoked' };
export type Refusal = { error: 'locked'; wait: number } | { error: 'off' | 'weak_code' | 'wrong_code' | 'wrong_password' | 'weak_password' };

export type Auth = ReturnType<typeof createAuth>;

export function createAuth({ keys, now, random, code }: AuthDeps) {
  const read = async <T>(key: string): Promise<T | undefined> => {
    const text = await keys.get(key);
    return text === undefined ? undefined : (JSON.parse(text) as T);
  };
  const write = (key: string, value: unknown) => keys.put(key, JSON.stringify(value));

  // 核对密码一个接一个来：同时发很多个，也不能多试几次
  let line: Promise<unknown> = Promise.resolve();
  const inLine = <T>(work: () => Promise<T>): Promise<T> => {
    const result = line.then(work, work);
    line = result.catch(() => {});
    return result;
  };

  /** 试一次密码或同步码。错多了要等，等的时候对的也不收 */
  const attempt = (right: () => Promise<boolean>, error: 'wrong_code' | 'wrong_password'): Promise<Refusal | null> =>
    inLine(async () => {
      const { wrong, until } = (await read<{ wrong: number; until: number }>(TRIES)) ?? { wrong: 0, until: 0 };
      // 服务端的钟往回调过时，最多也只等这么久
      const wait = Math.min(MAX_WAIT_MS, until - now());
      if (wait > 0) return { error: 'locked', wait };
      if (await right()) {
        if (wrong > 0) await keys.delete(TRIES);
        return null;
      }
      const times = wrong + 1;
      const next = times < FREE_TRIES ? 0 : Math.min(MAX_WAIT_MS, WAIT_MS * 2 ** (times - FREE_TRIES));
      await write(TRIES, { wrong: times, until: next && now() + next });
      return next ? { error: 'locked', wait: next } : { error };
    });

  const isSetUp = async (): Promise<boolean> => (await keys.get(PASSWORD)) !== undefined;

  /** 后台的同步码能不能用 */
  const codeState = (): 'ok' | 'off' | 'weak_code' => (!code ? 'off' : code.length < MIN_CODE ? 'weak_code' : 'ok');

  const check = (password: string): Promise<Refusal | null> =>
    attempt(async () => {
      const saved = await read<{ salt: string; hash: string }>(PASSWORD);
      return saved !== undefined && password.length <= MAX_PASSWORD && (await sameText(hex(await derivePasswordHash(password, bytes(saved.salt))), saved.hash));
    }, 'wrong_password');

  /** 第一次设，或者忘了重设：都要后台的同步码。已经授权的设备不受影响 */
  async function setPassword(sent: string, password: string): Promise<Refusal | null> {
    const state = codeState();
    if (state !== 'ok') return { error: state };
    if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) return { error: 'weak_password' };
    const refused = await attempt(() => sameText(sent, code!), 'wrong_code');
    if (refused) return refused;
    const salt = random(16);
    await write(PASSWORD, { salt: hex(salt), hash: hex(await derivePasswordHash(password, salt)) });
    return null;
  }

  /** 授权一台设备，返回给它的凭证 */
  async function addDevice(name: string): Promise<{ id: string; name: string; token: string }> {
    const [id, secret] = [hex(random(8)), hex(random(32))];
    const at = now();
    const row: DeviceRow = { name: name.trim().slice(0, MAX_NAME) || '没起名字的设备', hash: await sha256(secret), addedAt: at, seenAt: at, renewedAt: at };
    await write(DEVICE + id, row);
    return { id, name: row.name, token: `${id}.${secret}` };
  }

  /** 拿着这个凭证的是哪台设备 */
  async function who(token: string | undefined): Promise<Who> {
    const [, id, secret] = /^([0-9a-f]{16})\.([0-9a-f]{64})$/.exec(token ?? '') ?? [];
    if (!id || !secret) return { state: 'none' };
    const row = await read<DeviceRow>(DEVICE + id);
    if (!row || !(await sameText(await sha256(secret), row.hash))) return { state: 'none' };
    if (row.revoked) return { state: 'revoked' };
    const at = now();
    const renew = at - row.renewedAt > RENEW_MS;
    if (renew || at - row.seenAt > SEEN_MS) await write(DEVICE + id, { ...row, seenAt: at, renewedAt: renew ? at : row.renewedAt });
    return { state: 'ok', id, name: row.name, renew };
  }

  async function devices(): Promise<DeviceInfo[]> {
    const rows = (await keys.list(DEVICE)).map(({ key, value }) => ({ id: key.slice(DEVICE.length), row: JSON.parse(value) as DeviceRow }));
    return rows
      .filter(({ row }) => !row.revoked)
      .map(({ id, row: { name, addedAt, seenAt } }) => ({ id, name, addedAt, seenAt }))
      .sort((a, b) => b.seenAt - a.seenAt);
  }

  /** 取消授权：它下次联网时会知道，清掉自己的数据 */
  async function revoke(id: string): Promise<void> {
    const row = await read<DeviceRow>(DEVICE + id);
    if (row) await write(DEVICE + id, { ...row, revoked: true });
  }

  /** 设备自己不同步了：数据留着，不用通知它 */
  const leave = (id: string) => keys.delete(DEVICE + id);

  return { isSetUp, codeState, check, setPassword, addDevice, who, devices, revoke, leave };
}
