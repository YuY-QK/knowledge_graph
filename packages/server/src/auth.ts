// 哪些设备能同步。规则见技术设计 7.2、7.3 和 ADR 004
import { hex, sha256 } from './hex.ts';
import { hashPin } from './password-hash.ts';
import type { KeyStore, RecordStore } from './ports.ts';
import { sameText } from './same-text.ts';

/** 太短的同步码猜得出来，当作没设好 */
export const MIN_CODE = 12;
const MAX_NAME = 20;
/** 点了“连新设备”以后，多久之内能连 */
const INVITE_MS = 10 * 60_000;
/** 家长密码只有 4 位，每次打开只许错这么几次，错完就关上 */
const INVITE_TRIES = 5;
/** 错几次以后开始要等；之后每错一次，等的时间翻倍 */
const FREE_TRIES = 5;
const WAIT_MS = 60_000;
const MAX_WAIT_MS = 15 * 60_000;
/** 隔多久更新一次“上次使用” */
const SEEN_MS = 10 * 60_000;
/** 隔多久给凭证续期 */
const RENEW_MS = 86_400_000;

const INVITE = 'invite';
const TRIES = 'tries';
const DEVICE = 'device:';

export interface AuthDeps {
  keys: KeyStore;
  /** 家长密码的校验值和别的数据一起同步，从这里读 */
  records: RecordStore;
  now: () => number;
  random: (bytes: number) => Uint8Array<ArrayBuffer>;
  /** 后台设的同步码：连第一台设备、忘了家长密码时用 */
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
export type Refusal = { error: 'locked'; wait: number } | { error: 'wrong_pin'; left: number } | { error: 'off' | 'weak_code' | 'wrong_code' | 'closed' };

export type Auth = ReturnType<typeof createAuth>;

export function createAuth({ keys, records, now, random, code }: AuthDeps) {
  const read = async <T>(key: string): Promise<T | undefined> => {
    const text = await keys.get(key);
    return text === undefined ? undefined : (JSON.parse(text) as T);
  };
  const write = (key: string, value: unknown) => keys.put(key, JSON.stringify(value));

  // 一个接一个来：同时发很多个，也不能多试几次
  let line: Promise<unknown> = Promise.resolve();
  const inLine = <T>(work: () => Promise<T>): Promise<T> => {
    const result = line.then(work, work);
    line = result.catch(() => {});
    return result;
  };

  /** 核对同步码。错多了要等，等的时候对的也不收 */
  const checkCode = async (sent: string): Promise<Refusal | null> => {
    const usable = codeState();
    if (usable !== 'ok') return { error: usable };
    return inLine(async () => {
      const { wrong, until } = (await read<{ wrong: number; until: number }>(TRIES)) ?? { wrong: 0, until: 0 };
      // 服务端的钟往回调过时，最多也只等这么久
      const wait = Math.min(MAX_WAIT_MS, until - now());
      if (wait > 0) return { error: 'locked', wait };
      if (await sameText(sent, code!)) {
        if (wrong > 0) await keys.delete(TRIES);
        return null;
      }
      const times = wrong + 1;
      const next = times < FREE_TRIES ? 0 : Math.min(MAX_WAIT_MS, WAIT_MS * 2 ** (times - FREE_TRIES));
      await write(TRIES, { wrong: times, until: next && now() + next });
      return next ? { error: 'locked', wait: next } : { error: 'wrong_code' };
    });
  };

  /** 家长密码，和设备上存的是同一份；还没有就是空的 */
  const readLock = async () => {
    const [lock] = await records.getRecords([{ type: 'lock', id: 'parent' }]);
    const { salt, hash } = lock?.fields ?? {};
    return typeof salt === 'string' && typeof hash === 'string' ? { salt, hash } : undefined;
  };
  /** 家里已经在用了：新设备要先连上 */
  const isSetUp = async (): Promise<boolean> => (await readLock()) !== undefined;

  /** 后台的同步码能不能用 */
  const codeState = (): 'ok' | 'off' | 'weak_code' => (!code ? 'off' : code.length < MIN_CODE ? 'weak_code' : 'ok');

  /** 接下来 10 分钟可以连新设备。返回到什么时候 */
  async function invite(): Promise<number> {
    const until = now() + INVITE_MS;
    await inLine(() => write(INVITE, { until, left: INVITE_TRIES }));
    return until;
  }
  const stopInvite = () => inLine(() => keys.delete(INVITE));

  /** 新设备输家长密码。只有已经连着的设备点了“连新设备”才收，错几次就关上，所以 4 位也猜不出来 */
  const checkPin = (pin: string): Promise<Refusal | null> =>
    inLine(async () => {
      const open = await read<{ until: number; left: number }>(INVITE);
      // 服务端的钟往回调过时，不能一直开着
      if (!open || open.until <= now() || open.until > now() + INVITE_MS) return { error: 'closed' };
      const lock = await readLock();
      if (!lock) return { error: 'closed' };
      if (/^\d{4}$/.test(pin) && (await sameText(await hashPin(pin, lock.salt), lock.hash))) return null;
      const left = open.left - 1;
      if (left > 0) await write(INVITE, { ...open, left });
      else await keys.delete(INVITE);
      return left > 0 ? { error: 'wrong_pin', left } : { error: 'closed' };
    });

  /** 授权一台设备，返回给它的凭证。名字重了就在后面加号码 */
  async function addDevice(name: string): Promise<{ id: string; name: string; token: string }> {
    const [id, secret] = [hex(random(8)), hex(random(32))];
    const at = now();
    const base = name.trim().slice(0, MAX_NAME) || '设备';
    const taken = new Set((await devices()).map((one) => one.name));
    let unique = base;
    for (let i = 2; taken.has(unique); i++) unique = `${base} ${i}`;
    const row: DeviceRow = { name: unique, hash: await sha256(secret), addedAt: at, seenAt: at, renewedAt: at };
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

  return { isSetUp, codeState, checkCode, checkPin, invite, stopInvite, addDevice, who, devices, revoke, leave };
}
