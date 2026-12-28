import { saveLock, type Lock } from '@kg/core';
import { getMeta, setMeta } from '../../data/family/db.ts';
import { act } from './store.ts';

// 家长密码只有一个，4 位：平时防孩子误点；连新设备时服务端也核对它，算法要和 packages/server/src/password-hash.ts 一样
export const PIN_LENGTH = 4;
/** 多久没操作自动锁上 */
export const AUTO_LOCK_MS = 5 * 60_000;
const MAX_WRONG = 5;
const WAIT_MS = 60_000;

const hex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

async function hashPin(pin: string, salt: string): Promise<string> {
  const encode = (value: string) => new TextEncoder().encode(value);
  const key = await crypto.subtle.importKey('raw', encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encode(salt), iterations: 100_000 }, key, 256);
  return hex(new Uint8Array(bits));
}

export async function setPin(pin: string): Promise<void> {
  if (!/^\d{4}$/.test(pin)) throw new Error('要 4 位数字');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPin(pin, salt);
  await act(() => saveLock({ salt, hash }));
  await setMeta('pinTries', { wrong: 0, until: 0 });
}

interface Tries {
  wrong: number;
  until: number;
}
const tries = async (): Promise<Tries> => (await getMeta<Tries>('pinTries')) ?? { wrong: 0, until: 0 };

/** 还要等多少毫秒才能再试；0 表示可以试。时钟被往前拨过时，最多也只等 1 分钟 */
export async function pinWait(): Promise<number> {
  return Math.min(WAIT_MS, Math.max(0, (await tries()).until - Date.now()));
}

/** 连错 5 次要等 1 分钟，重新打开应用也一样 */
export async function checkPin(pin: string, lock: Lock): Promise<'ok' | 'wrong' | 'wait'> {
  if ((await pinWait()) > 0) return 'wait';
  if ((await hashPin(pin, lock.salt)) === lock.hash) {
    await setMeta('pinTries', { wrong: 0, until: 0 });
    return 'ok';
  }
  const wrong = (await tries()).wrong + 1;
  const locked = wrong >= MAX_WRONG;
  await setMeta('pinTries', locked ? { wrong: 0, until: Date.now() + WAIT_MS } : { wrong, until: 0 });
  return locked ? 'wait' : 'wrong';
}
