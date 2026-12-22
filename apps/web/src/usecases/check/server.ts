import { callCheck, CheckError } from '../../data/check/api.ts';
import { getMeta, setMeta } from '../../data/check/db.ts';
import type { Results, Timed } from './results.ts';

export const loadCode = async () => (await getMeta<string>('code')) ?? '';

export function saveCode(input: string): Promise<void> {
  const code = input.trim();
  // 请求头里放不了中文和全角符号
  if (!/^[\x21-\x7e]*$/.test(code)) return Promise.reject(new CheckError('测试码只能是英文字母、数字和半角符号'));
  return setMeta('code', code);
}

export const reason = (error: unknown) => (error instanceof CheckError ? error.message : '出错了');

/** 连 5 次，取中位数 */
export async function ping(): Promise<NonNullable<Results['ping']>> {
  const code = await loadCode();
  const times: number[] = [];
  try {
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      await callCheck('ping', code);
      times.push(performance.now() - start);
    }
  } catch (error) {
    return { ok: false, error: reason(error) };
  }
  times.sort((a, b) => a - b);
  return { ok: true, medianMs: Math.round(times[2]!) };
}

export async function runServerTest(kind: 'hash' | 'bulk'): Promise<Timed> {
  const code = await loadCode();
  const start = performance.now();
  const clientMs = () => Math.round(performance.now() - start);
  try {
    const body = await callCheck<{ ok: boolean; ms?: number; count?: number }>(kind, code, {});
    return {
      ok: body.ok,
      clientMs: clientMs(),
      ...(body.ms !== undefined && { serverMs: body.ms }),
      ...(body.count !== undefined && { count: body.count }),
    };
  } catch (error) {
    return { ok: false, clientMs: clientMs(), error: reason(error) };
  }
}
