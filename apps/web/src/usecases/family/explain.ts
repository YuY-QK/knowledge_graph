import {
  deleteExplanation, reviewExplanation, subjectFamily, subjectGraph, SUBJECTS, submitExplanation, waitingExplanations,
  type Explanation, type ExplainResult, type ExplainWay, type Family, type Graph, type PointCheck, type Subject,
} from '@kg/core';
import { act, familyState, viewingSubject } from './store.ts';

/** 孩子讲完，交给家长 */
export const submitExplain = (input: { kid: string; node: string; way: ExplainWay; text: string }) =>
  act((ctx, family) => submitExplanation(ctx, family, input));

export const reviewExplain = (id: string, review: { result: ExplainResult; fluent: boolean; checks: PointCheck[] }) =>
  act((ctx, family) => reviewExplanation(ctx, family, id, review));

export const removeExplain = (id: string) => act((_, family) => deleteExplanation(family, id));

/** 等家长评价的；停用了的知识点不算 */
export const waitingFor = (family: Family, graph: Graph, kid: string): Explanation[] =>
  waitingExplanations(family, kid).filter((one) => graph.byId.get(one.node)?.hidden === false);

/** 这个孩子全部学科里有几个讲解等评价 */
export function waitingCount(kid: string): number {
  const state = familyState();
  return state.status === 'ready' ? waitingFor(state.family, state.graph, kid).length : 0;
}

/** 页面上没在看的学科里，这个孩子有几个讲解等评价。顶栏“家长”上的数字是全部学科的 */
export function waitingElsewhere(kid: string): { subject: Subject; count: number }[] {
  const state = familyState();
  if (state.status !== 'ready') return [];
  return SUBJECTS.filter(({ id }) => id !== viewingSubject()).map(({ id }) => ({
    subject: id,
    count: waitingFor(subjectFamily(state.family, state.graph, id), subjectGraph(state.graph, id), kid).length,
  })).filter(({ count }) => count > 0);
}
