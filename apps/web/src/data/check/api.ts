/** 出错原因直接是给家长看的话；里面不能带测试码 */
export class CheckError extends Error {}

const REASONS: Record<number, string> = {
  401: '测试码不对',
  404: '服务器没有开启测试接口（检查后台的 CHECK_CODE 密钥有没有加上）',
  429: '测试码错太多次了，过 1 分钟再试',
};

/** 有 body 就是 POST */
export async function callCheck<T>(path: 'ping' | 'sync' | 'hash' | 'bulk', code: string, body?: unknown): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 30_000);
  try {
    const response = await fetch(`/api/check/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'x-check-code': code, 'content-type': 'application/json' },
      body: body === undefined ? null : JSON.stringify(body),
      cache: 'no-store',
      signal: abort.signal,
    });
    if (!response.ok) throw new CheckError(REASONS[response.status] ?? `服务器出错（${response.status}）`);
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof CheckError) throw error;
    throw new CheckError(abort.signal.aborted ? '等了 30 秒服务器没回应' : '连不上服务器');
  } finally {
    clearTimeout(timer);
  }
}
