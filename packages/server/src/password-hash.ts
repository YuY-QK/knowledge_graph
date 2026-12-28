import { hex } from './hex.ts';

// Cloudflare Workers 的 PBKDF2 单次最多 100000 轮（workerd 源码 limit-enforcer.h 的默认上限），
// 所以分几次接力凑够总轮数。不要调大 ITERATIONS：本机不会报错，线上会
const ITERATIONS = 100_000;
const ROUNDS = 6;

/** 4 位家长密码的校验值。要和网页上存的算法一样（apps/web/src/usecases/family/lock.ts） */
export async function hashPin(pin: string, salt: string): Promise<string> {
  const encode = (text: string) => new TextEncoder().encode(text);
  const key = await crypto.subtle.importKey('raw', encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encode(salt), iterations: ITERATIONS }, key, 256);
  return hex(new Uint8Array(bits));
}

/** 设备测试用的计算量：6 次 PBKDF2-SHA-256，每次的输出作为下一次的密码 */
export async function derivePasswordHash(password: string, salt: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  let secret = new TextEncoder().encode(password);
  for (let round = 0; round < ROUNDS; round++) {
    const key = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);
    secret = new Uint8Array(bits);
  }
  return secret;
}
