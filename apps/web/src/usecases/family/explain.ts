import {
  deleteExplanation, reviewExplanation, submitExplanation, waitingExplanations,
  type Explanation, type ExplainResult, type ExplainWay, type Family, type Graph, type PointCheck,
} from '@kg/core';
import { act } from './store.ts';

/** 孩子讲完，交给家长 */
export const submitExplain = (input: { kid: string; node: string; way: ExplainWay; text: string }) =>
  act((ctx, family) => submitExplanation(ctx, family, input));

export const reviewExplain = (id: string, review: { result: ExplainResult; checks: PointCheck[] }) =>
  act((ctx, family) => reviewExplanation(ctx, family, id, review));

export const removeExplain = (id: string) => act((_, family) => deleteExplanation(family, id));

/** 等家长评价的；停用了的知识点不算 */
export const waitingFor = (family: Family, graph: Graph, kid: string): Explanation[] =>
  waitingExplanations(family, kid).filter((one) => graph.byId.get(one.node)?.hidden === false);
