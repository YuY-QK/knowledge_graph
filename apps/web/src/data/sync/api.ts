import { SYNC_VERSION, type SyncRequest, type SyncResponse } from '@kg/core';

/** offline 连不上；busy 服务端一时出错，过会儿再试；其余的要人来处理 */
export type SyncProblem = 'offline' | 'busy' | 'locked' | 'denied' | 'off' | 'weak' | 'version' | 'rejected';

export class SyncError extends Error {
  readonly problem: SyncProblem;
  constructor(problem: SyncProblem) {
    super(problem);
    this.problem = problem;
  }
}

async function problemOf(response: Response): Promise<SyncProblem> {
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (response.status === 401) return 'denied';
  if (response.status === 429) return 'locked';
  if (response.status === 404 || response.status === 405 || body.error === 'off') return 'off';
  if (body.error === 'weak_code') return 'weak';
  if (response.status === 409) return 'version';
  return response.status === 400 || response.status === 413 ? 'rejected' : 'busy';
}

export async function callSync(code: string, request: Omit<SyncRequest, 'version'>): Promise<SyncResponse> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 30_000);
  try {
    const response = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'x-sync-code': code, 'content-type': 'application/json' },
      body: JSON.stringify({ version: SYNC_VERSION, ...request }),
      cache: 'no-store',
      signal: abort.signal,
    });
    if (!response.ok) throw new SyncError(await problemOf(response));
    return (await response.json()) as SyncResponse;
  } catch (error) {
    throw error instanceof SyncError ? error : new SyncError('offline');
  } finally {
    clearTimeout(timer);
  }
}
