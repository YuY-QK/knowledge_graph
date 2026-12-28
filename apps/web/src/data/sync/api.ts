import { SYNC_VERSION, type SyncRequest, type SyncResponse } from '@kg/core';

/**
 * offline 连不上；busy 服务端一时出错，过会儿再试；unknown 服务端不认得这台设备，要重新连；
 * revoked 这台设备被取消了授权，只有服务端明确说了才算；其余的要人来处理
 */
export type SyncProblem = 'offline' | 'busy' | 'locked' | 'denied' | 'off' | 'weak' | 'version' | 'rejected' | 'unknown' | 'revoked';

export class SyncError extends Error {
  readonly problem: SyncProblem;
  constructor(problem: SyncProblem) {
    super(problem);
    this.problem = problem;
  }
}

function syncProblem({ status, body }: Answer): SyncProblem {
  if (body['error'] === 'not_connected') return 'unknown';
  if (body['error'] === 'revoked') return 'revoked';
  if (status === 401) return 'denied';
  if (status === 429) return 'locked';
  if (status === 404 || status === 405 || body['error'] === 'off') return 'off';
  if (body['error'] === 'weak_code') return 'weak';
  if (status === 409) return 'version';
  return status === 400 || status === 413 ? 'rejected' : 'busy';
}

interface Answer {
  status: number;
  body: Record<string, unknown>;
}

/** 连不上返回 null */
async function call(path: string, body?: object, headers: Record<string, string> = {}): Promise<Answer | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 30_000);
  try {
    const response = await fetch(`/api${path}`, {
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
      headers: { ...(body && { 'content-type': 'application/json' }), ...headers },
      cache: 'no-store',
      signal: abort.signal,
    });
    const answer: unknown = await response.json().catch(() => ({}));
    return { status: response.status, body: typeof answer === 'object' && answer !== null ? (answer as Record<string, unknown>) : {} };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 连上的设备靠 Cookie；以前填过同步码、还没换过来的，带着同步码 */
export async function callSync(code: string | null, request: Omit<SyncRequest, 'version'>): Promise<SyncResponse> {
  const answer = await call('/sync', { version: SYNC_VERSION, ...request }, code ? { 'x-sync-code': code } : {});
  if (!answer) throw new SyncError('offline');
  if (answer.status !== 200) throw new SyncError(syncProblem(answer));
  return answer.body as unknown as SyncResponse;
}

/** 连设备、取备份这些没办成的原因。wait 是还要等多少毫秒，left 是还能试几次 */
export type AccessProblem =
  | { type: 'locked'; wait: number }
  | { type: 'wrong_pin'; left: number }
  | { type: 'offline' | 'busy' | 'off' | 'weak_code' | 'wrong_code' | 'closed' | 'not_connected' | 'not_found' };
export type Result<T> = { ok: true; value: T } | { ok: false; problem: AccessProblem };

const KNOWN = ['off', 'weak_code', 'wrong_code', 'closed', 'not_connected', 'not_found'] as const;

/** 设备、服务端备份的接口都从这里走 */
export async function callAccess<T>(path: string, body?: object): Promise<Result<T>> {
  const answer = await call(path, body);
  if (!answer) return { ok: false, problem: { type: 'offline' } };
  if (answer.status === 200) return { ok: true, value: answer.body as T };
  const error = answer.body['error'];
  if (error === 'locked') return { ok: false, problem: { type: 'locked', wait: Number(answer.body['wait']) || 60_000 } };
  if (error === 'wrong_pin') return { ok: false, problem: { type: 'wrong_pin', left: Number(answer.body['left']) || 1 } };
  if (error === 'revoked') return { ok: false, problem: { type: 'not_connected' } };
  return { ok: false, problem: { type: KNOWN.find((one) => one === error) ?? 'busy' } };
}
