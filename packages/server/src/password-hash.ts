// Cloudflare Workers 的 PBKDF2 单次最多 100000 轮（workerd 源码 limit-enforcer.h 的默认上限），
// 所以分几次接力凑够总轮数。不要调大 ITERATIONS：本机不会报错，线上会
const ITERATIONS = 100_000;
const ROUNDS = 6;

/** 密码校验值：6 次 PBKDF2-SHA-256，每次的输出作为下一次的密码。正式版的密码也用这个 */
export async function derivePasswordHash(password: string, salt: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  let secret = new TextEncoder().encode(password);
  for (let round = 0; round < ROUNDS; round++) {
    const key = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);
    secret = new Uint8Array(bits);
  }
  return secret;
}
