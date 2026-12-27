// 讲一讲：孩子讲完交给家长，家长评价。规则见 PRD 的 P07 和 P11
import { assignTask, openTasks, type ActionContext } from './actions.ts';
import type { Change } from './changes.ts';
import type { Explanation, ExplainResult, ExplainWay, Family, PointCheck } from './family.ts';
import { foldProgress } from './progress.ts';

const DAY = 86_400_000;
/** 孩子首页显示几天内的评价结果，最多几条 */
const REVIEW_DAYS = 3;
const MAX_REVIEWS = 2;

/** 写下来的内容不能交时说明原因 */
export const explainProblem = (way: ExplainWay, text: string): string | null =>
  way === 'text' && text.trim() === '' ? '先写几句，再交给家长' : null;

/** 交给家长。交了以后“讲一讲”的任务就算完成 */
export function submitExplanation(
  ctx: ActionContext, family: Family, input: { kid: string; node: string; way: ExplainWay; text: string },
): Change[] {
  const { kid, node, way } = input;
  const problem = explainProblem(way, input.text);
  if (problem) throw new Error(problem);
  const fields = { node, way, text: way === 'text' ? input.text.trim() : '', at: ctx.now, result: null, checks: [], reviewedAt: null };
  return [
    { type: 'explanation', id: ctx.newId(), kid, fields },
    ...openTasks(family, { kid, node, kind: 'explain' }).map(({ id }): Change => ({ type: 'task', id, kid, fields: { doneAt: ctx.now } })),
  ];
}

/**
 * 家长评价。讲明白了就点亮；再练练会重新布置，没学的记成学过，和做题没通过一样。
 * fluent 是讲得很熟，只用来看哪里熟、哪里薄弱，星星亮得一样久。
 * 每个要点的对错只帮助判断，不影响结果。已经评价过或删掉了就不动。
 */
export function reviewExplanation(
  ctx: ActionContext, family: Family, id: string, review: { result: ExplainResult; fluent?: boolean; checks: PointCheck[] },
): Change[] {
  const explanation = family.explanations.find((one) => one.id === id);
  if (!explanation || explanation.review) return [];
  const { kid, node } = explanation;
  const { result } = review;
  const checks = review.checks.map(({ text, ok, wrong }) => ({ text, ok, ...(wrong && !ok && { wrong }) }));
  const seen = { node, at: ctx.now, day: ctx.day };
  const changes: Change[] = [
    { type: 'explanation', id, kid, fields: { result, checks, reviewedAt: ctx.now, fluent: result === 'pass' && review.fluent === true } },
    // 编号跟着讲解走：两位家长在两台设备上都评价了，也只算一次
    { type: 'event', id: `explain-${id}`, kid, fields: { ...seen, effect: result === 'pass' ? 'pass' : 'none' } },
  ];
  if (result === 'pass') return changes;
  const learned = foldProgress(family.events.filter((event) => event.kid === kid)).get(node)?.learned ?? false;
  if (!learned) changes.push({ type: 'event', id: `explain-${id}-learned`, kid, fields: { ...seen, effect: 'set', learned: true, level: 0 } });
  return [...changes, ...assignTask(ctx, family, { kid, node, kind: 'explain' })];
}

/** 孩子点错了交上来的，直接删掉 */
export function deleteExplanation(family: Family, id: string): Change[] {
  const explanation = family.explanations.find((one) => one.id === id);
  return explanation ? [{ type: 'explanation', id, kid: explanation.kid, deleted: true }] : [];
}

/** 等家长评价的，先交的在前 */
export const waitingExplanations = (family: Family, kid: string): Explanation[] =>
  family.explanations.filter((one) => one.kid === kid && one.review === null);

/** 这个知识点最近一次评价 */
export const lastReview = (family: Family, kid: string, node: string): Explanation | undefined =>
  family.explanations
    .filter((one) => one.kid === kid && one.node === node && one.review !== null)
    .sort((a, b) => b.review!.at - a.review!.at)[0];

/** 讲得怎么样：weak 薄弱（再练练），basic 基本会（讲明白了），fluent 熟练 */
export type TellingLevel = 'weak' | 'basic' | 'fluent';

export const tellingLevel = ({ result, fluent }: NonNullable<Explanation['review']>): TellingLevel =>
  result === 'again' ? 'weak' : fluent ? 'fluent' : 'basic';

/**
 * 还要补的要点：讲错的都算；没讲到的，再练练时才算。
 * 家长一条都没标，说明没用它，不能当成都没讲到。
 */
export function pointsToFix({ result, checks }: NonNullable<Explanation['review']>): PointCheck[] {
  if (!checks.some(({ ok, wrong }) => ok || wrong)) return [];
  return checks.filter(({ ok, wrong }) => !ok && (wrong || result === 'again'));
}

export interface Telling {
  node: string;
  level: TellingLevel;
  /** 最近一次评价过的 */
  last: Explanation;
  /** 评价过几次 */
  times: number;
}

/** 每个讲过的知识点讲得怎么样，按最近一次评价算；刚评价的在前 */
export function tellings(family: Family, kid: string): Telling[] {
  const found = new Map<string, Telling>();
  const reviewed = family.explanations.filter((one) => one.kid === kid && one.review !== null).sort((a, b) => b.review!.at - a.review!.at);
  for (const last of reviewed) {
    const known = found.get(last.node);
    if (known) known.times += 1;
    else found.set(last.node, { node: last.node, level: tellingLevel(last.review!), last, times: 1 });
  }
  return [...found.values()];
}

/** 孩子首页的评价结果：最近几天的，新的在前；同一个知识点只留最后一次，又讲了一遍的不再显示 */
export function recentReviews(family: Family, kid: string, now: number): Explanation[] {
  const seen = new Set(waitingExplanations(family, kid).map((one) => one.node));
  return family.explanations
    .filter((one) => one.kid === kid && one.review !== null && now - one.review.at < REVIEW_DAYS * DAY)
    .sort((a, b) => b.review!.at - a.review!.at)
    .filter(({ node }) => !seen.has(node) && seen.add(node))
    .slice(0, MAX_REVIEWS);
}
