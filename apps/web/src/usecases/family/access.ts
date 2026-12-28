// 哪些设备能同步：连上、取消、看服务器上的备份。家长密码本身在 lock.ts
import { callAccess, type AccessProblem, type Result } from '../../data/sync/api.ts';
import { guessDevice, linkDevice, unlinkDevice } from './sync.ts';

export type { AccessProblem };

export interface AccessState {
  /** 后台的同步码：没设、太短、可以用 */
  code: 'ok' | 'off' | 'weak_code';
  /** 家里已经在用了，新设备要先连上 */
  setUp: boolean;
  /** 服务器认得这台设备 */
  device: { id: string; name: string } | null;
}

/** 服务器现在是什么情况 */
export const accessState = (): Promise<Result<AccessState>> => callAccess<AccessState>('/auth');

const connect = async (path: string, sent: object): Promise<AccessProblem | null> => {
  const result = await callAccess(path, { ...sent, name: guessDevice() });
  if (!result.ok) return result.problem;
  await linkDevice();
  return null;
};
/** 用同步码连上这台 */
export const connectByCode = (code: string): Promise<AccessProblem | null> => connect('/login', { code });
/** 用 4 位家长密码连上这台：要先在别的设备上点“连新设备” */
export const connectByPin = (pin: string): Promise<AccessProblem | null> => connect('/join', { pin });

const problemOf = (result: Result<unknown>): AccessProblem | null => (result.ok ? null : result.problem);

/** 接下来 10 分钟让新设备连。返回到什么时候为止 */
export async function inviteDevice(): Promise<Result<number>> {
  const start = Date.now();
  const result = await callAccess<{ until: number }>('/invite', {});
  // 两边的钟可能差一点，按这台的钟算 10 分钟
  return result.ok ? { ok: true, value: start + INVITE_MS } : result;
}
export const stopInvite = (): Promise<unknown> => callAccess('/invite/stop', {});
const INVITE_MS = 10 * 60_000;

/** 忘了家长密码：同步码对了返回 null，接着重新设 */
export const confirmCode = async (code: string): Promise<AccessProblem | null> => problemOf(await callAccess('/confirm', { code }));

export interface Device {
  id: string;
  name: string;
  addedAt: number;
  seenAt: number;
  /** 就是这一台 */
  here: boolean;
}
export async function listDevices(): Promise<Device[] | null> {
  const result = await callAccess<{ devices: Device[] }>('/devices');
  return result.ok ? result.value.devices : null;
}

/** 取消一台设备的授权：它下次联网时会清掉自己的数据 */
export const removeDevice = async (id: string): Promise<AccessProblem | null> => problemOf(await callAccess('/devices/remove', { id }));

/** 这台设备不再同步。没连上网也行，只是设备列表里还会留着它 */
export async function disconnectSync(): Promise<void> {
  await callAccess('/logout', {});
  await unlinkDevice();
}

/** 服务器上自动存的备份，新的在前，如 2026-12-28.txt */
export async function listBackups(): Promise<Result<string[]>> {
  const result = await callAccess<{ names: string[] }>('/backups');
  return result.ok ? { ok: true, value: result.value.names } : result;
}
export async function fetchBackup(name: string): Promise<Result<string>> {
  const result = await callAccess<{ text: string }>('/backups/read', { name });
  return result.ok ? { ok: true, value: result.value.text } : result;
}
