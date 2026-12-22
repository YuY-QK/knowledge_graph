import { reviewExplanation, submitExplanation, type Explanation, type ExplainMode, type Family } from '@kg/core';
import { act } from './store.ts';

export const handIn = (input: { kid: string; node: string; mode: ExplainMode; text: string }) =>
  act((ctx, family) => submitExplanation(ctx, family, input));

export const review = (explanation: Explanation, result: { clear: boolean; checks: Explanation['checks'] }) =>
  act((ctx, family) => reviewExplanation(ctx, family, explanation, result));

/** 这个孩子等家长评价的讲解；传了知识点就只看那一个 */
export const waitingExplanations = (family: Family, kid: string, node?: string): Explanation[] =>
  family.explanations.filter((one) => one.kid === kid && one.status === 'waiting' && (node === undefined || one.node === node));

const RECENT_MS = 3 * 86_400_000;

/** 最近 3 天的评价结果，新的在前，最多 2 条 */
export const recentReviews = (family: Family, kid: string): Explanation[] =>
  family.explanations
    .filter((one) => one.kid === kid && one.reviewedAt !== null && Date.now() - one.reviewedAt < RECENT_MS)
    .sort((a, b) => b.reviewedAt! - a.reviewedAt!)
    .slice(0, 2);
