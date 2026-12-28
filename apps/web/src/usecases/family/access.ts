// 家长密码：授权设备、删除前再确认一次、看服务器上的备份。4 位密码在 lock.ts，那个只防误点
import { callAccess, type AccessProblem, type Result } from '../../data/sync/api.ts';
import { linkDevice, unlinkDevice } from './sync.ts';

export type { AccessProblem };

export const MIN_PASSWORD = 10;

export interface AccessState {
  /** 后台的同步码：没设、太短、可以用 */
  code: 'ok' | 'off' | 'weak_code';
  /** 家里设过家长密码 */
  setUp: boolean;
  /** 服务器认得这台设备 */
  device: { id: string; name: string } | null;
}

/** 服务器现在是什么情况 */
export const accessState = (): Promise<Result<AccessState>> => callAccess<AccessState>('/auth');

const linkedAfter = async (result: Result<unknown>): Promise<AccessProblem | null> => {
  if (!result.ok) return result.problem;
  await linkDevice();
  return null;
};

/** 第一次设家长密码，或者忘了重设，都要后台的同步码。成功就连上这台 */
export const setPassword = async (sent: { code: string; password: string; name: string }): Promise<AccessProblem | null> => linkedAfter(await callAccess('/password', sent));

/** 用家长密码连上这台设备 */
export const login = async (sent: { password: string; name: string }): Promise<AccessProblem | null> => linkedAfter(await callAccess('/login', sent));

/** 再输一次家长密码：对了返回 null */
export async function confirmPassword(password: string): Promise<AccessProblem | null> {
  const result = await callAccess('/confirm', { password });
  return result.ok ? null : result.problem;
}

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
export async function removeDevice(id: string, password: string): Promise<AccessProblem | null> {
  const result = await callAccess('/devices/remove', { id, password });
  return result.ok ? null : result.problem;
}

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
export async function fetchBackup(name: string, password: string): Promise<Result<string>> {
  const result = await callAccess<{ text: string }>('/backups/read', { name, password });
  return result.ok ? { ok: true, value: result.value.text } : result;
}

/** 猜一个设备名字，家长可以改 */
export function guessDevice(): string {
  const { userAgent, maxTouchPoints } = navigator;
  if (/iPhone|Android.*Mobile/.test(userAgent)) return '手机';
  // iPad 上的 Safari 说自己是 Mac，但屏幕能点
  return /iPad|Android/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1) ? 'iPad' : '电脑';
}
