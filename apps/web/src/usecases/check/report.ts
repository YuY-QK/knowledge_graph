import { deviceInfo, isStandalone, LOCAL_ONLY } from './device.ts';
import { offlineSteps, offlineVerdict, type Note } from './notes.ts';
import { pingVerdict, serverVerdict, speechVerdict, VERDICT_TEXT, type Results, type Timed } from './results.ts';
import type { Voice } from './speech.ts';

export interface ReportInput {
  results: Results;
  notes: Note[];
  voices: Voice[];
  shellReady: boolean;
  persisted: boolean | undefined;
  firstOpened: number | undefined;
}

export const formatDate = (at: number) => new Date(at).toLocaleDateString('zh-CN');

/** 按日期算过了几天，和几点打开无关 */
export function daysSince(at: number): number {
  const day = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  return Math.round((day(Date.now()) - day(at)) / 86_400_000);
}

const yes = (value: boolean | undefined) => (value === undefined ? '没点' : value ? '听到了' : '没听到');

function timed(result: Timed | undefined): string {
  if (!result) return '没测';
  if (result.error) return `失败，${result.error}（${result.clientMs} 毫秒）`;
  const parts = [`本机看到 ${result.clientMs} 毫秒`];
  if (result.serverMs !== undefined) parts.push(`服务器报 ${result.serverMs} 毫秒`);
  if (result.count !== undefined) parts.push(`核对到 ${result.count} 条`);
  return `${result.ok ? '成功' : '失败'}，${parts.join('，')}`;
}

/** 给人发回来看的文字，不放测试码 */
export function buildReport({ results, notes, voices, shellReady, persisted, firstOpened }: ReportInput): string {
  const standalone = isStandalone();
  const steps = offlineSteps(notes);
  const done = (value: boolean) => (value ? '是' : '否');
  return [
    `知识星图 设备测试结果${LOCAL_ONLY ? '，预览版，没有服务器' : ''}（${new Date().toLocaleString('zh-CN')}）`,
    `1. 打开方式：${VERDICT_TEXT[standalone ? (shellReady ? 'pass' : 'untested') : 'fail']}。从主屏幕打开：${done(standalone)}；离线外壳就绪：${done(shellReady)}；长期保存：${persisted ? '批准了' : '没批准'}；第一次打开：${firstOpened ? `${formatDate(firstOpened)}，已过 ${daysSince(firstOpened)} 天` : '不知道'}`,
    ...(LOCAL_ONLY ? [] : [`2. 连服务器：${VERDICT_TEXT[pingVerdict(results)]}。${results.ping?.ok ? `5 次往返中位 ${results.ping.medianMs} 毫秒` : (results.ping?.error ?? '')}`]),
    `3. 离线保存：${VERDICT_TEXT[offlineVerdict(notes)]}。离线记过：${done(steps.written)}；重开后还在：${done(steps.reread)}${LOCAL_ONLY ? '' : `；之后传上去：${done(steps.uploaded)}`}；本机 ${notes.length} 条${LOCAL_ONLY ? '' : `，待上传 ${notes.filter((n) => !n.uploaded).length} 条`}`,
    `4. 朗读：${VERDICT_TEXT[speechVerdict(results)]}。第一句${yes(results.heard?.first)}，第二句${yes(results.heard?.second)}；中文声音 ${voices.length} 个：${voices.map((v) => `${v.name}(${v.lang}${v.local ? '，自带' : '，联网'})`).join('、') || '无'}`,
    ...(LOCAL_ONLY ? [] : [`5. 服务器测试：${VERDICT_TEXT[serverVerdict(results)]}。密码计算：${timed(results.hash)}；批量写读：${timed(results.bulk)}`]),
    `iPadOS 版本（手填）：${results.osVersion?.trim() || '没填'}`,
    ...deviceInfo(),
  ].join('\n');
}
