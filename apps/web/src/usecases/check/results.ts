import { getMeta, setMeta } from '../../data/check/db.ts';

export interface Timed {
  ok: boolean;
  /** 从这台设备看到的耗时（毫秒） */
  clientMs: number;
  /** 服务器自己报的耗时；Cloudflare 上可能是 0 */
  serverMs?: number;
  count?: number;
  error?: string;
}

/** 做过的测试结果，重启后还在 */
export interface Results {
  ping?: { ok: boolean; medianMs?: number; error?: string };
  heard?: { first?: boolean; second?: boolean };
  hash?: Timed;
  bulk?: Timed;
  osVersion?: string;
}

export async function loadResults(): Promise<Results> {
  return (await getMeta<Results>('results')) ?? {};
}

export function saveResults(results: Results): Promise<void> {
  return setMeta('results', results);
}

export type Verdict = 'pass' | 'fail' | 'untested';

export const VERDICT_TEXT: Record<Verdict, string> = { pass: '通过', fail: '没通过', untested: '还没测' };

export function speechVerdict({ heard }: Results): Verdict {
  if (heard?.first === false || heard?.second === false) return 'fail';
  return heard?.first && heard.second ? 'pass' : 'untested';
}

export function pingVerdict({ ping }: Results): Verdict {
  return ping ? (ping.ok ? 'pass' : 'fail') : 'untested';
}

export function serverVerdict({ hash, bulk }: Results): Verdict {
  if (hash?.ok === false || bulk?.ok === false) return 'fail';
  return hash && bulk ? 'pass' : 'untested';
}
