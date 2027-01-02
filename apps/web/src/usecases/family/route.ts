// 今天的路线：读出今天排了哪几步、做到哪了；点“开始”时存下来，别的设备上看到的一样
import {
  bookList, currentBook, openPlacement, planRoute, resumeRoute, routeId, saveRoute, stepDone, stepLeft, todayPrep, waitingExplanations,
  type Family, type Graph, type Kid, type Route, type RouteStep,
} from '@kg/core';
import { canAsk } from './placement.ts';
import { nextToLearn, prepsOf } from './prep.ts';
import { quizSize } from './quiz.ts';
import { act, isToday, kidView, localDay, viewingSubject } from './store.ts';

export interface RouteView {
  steps: (RouteStep & { done: boolean; /** 还没做的知识点 */ left: string[]; minutes: number })[];
  later: string[];
  /** 正在做第几步；都做完了是 -1 */
  current: number;
  /** 什么时候开始的；还没点过“开始”、也没预习过是 null */
  startedAt: number | null;
}

/** 一道题大约一分钟，看讲解、讲一讲各约三分钟 */
const READ = 3;
const EXPLAIN = 3;
const PLACEMENT = 10;
/** 看讲解、动手、试一两道 */
const PREP = 8;
/** 混合复习一颗出两道 */
const EACH = 2;

export function todayRoute(kid: Kid, family: Family, graph: Graph): RouteView {
  const now = Date.now();
  const view = kidView(kid);
  const exists = (id: string) => graph.byId.get(id)?.hidden === false;
  const usable = (id: string) => exists(id) && canAsk(graph.byId.get(id)!);
  const preps = prepsOf(kid, family, graph);
  const prep = todayPrep(preps, isToday);
  const input = {
    view, usable, exists, now, prep: prep?.node,
    tasks: family.tasks.filter((task) => task.kid === kid.id && task.doneAt === null && exists(task.node)),
    placement: openPlacement(family, kid.id) !== undefined,
    waiting: waitingExplanations(family, kid.id).some(({ node }) => exists(node)),
    next: (used: ReadonlySet<string>) => {
      const book = currentBook(bookList(graph, view), graph, kid.grade);
      return nextToLearn({ ...book, nodes: book.nodes.filter(({ id }) => !used.has(id)) }, view, preps)?.id;
    },
  };
  const id = routeId(kid.id, localDay(now), viewingSubject());
  const stored = family.routes.find((one) => one.id === id);
  const { steps, later } = stored ? resumeRoute(stored, family, kid.id, input) : planRoute(input);
  const size = (node: string) => quizSize(graph.byId.get(node)!, family.rules.quizCount);
  const minutes = ({ kind, nodes }: RouteStep) =>
    ({ placement: () => PLACEMENT, review: () => nodes.length * EACH, mend: () => size(nodes[0]!) + 2, learn: () => READ + size(nodes[0]!), explain: () => EXPLAIN, prep: () => PREP })[kind]();
  const all = steps.map((step) => ({ ...step, done: stepDone(family, kid.id, step, usable), left: stepLeft(family, kid.id, step, usable), minutes: minutes(step) }));
  // 预习不存在路线里，预习过也算开始了
  const begun = [...(stored?.steps ?? []).map(({ at }) => at), ...(prep?.doneAt ? [prep.doneAt] : [])];
  return { steps: all, later, current: all.findIndex(({ done }) => !done), startedAt: begun.length > 0 ? Math.min(...begun) : null };
}

/** 点“开始”时存；和存着的一样就不写。预习每次现算，不存：旧版的应用不认识这一种，会整条读不出来 */
export const keepRoute = ({ steps, later }: RouteView, kid: string) => {
  const subject = viewingSubject();
  return act((ctx, family) => {
    const plain: Pick<Route, 'steps' | 'later'> = { steps: steps.filter(({ kind }) => kind !== 'prep').map(({ kind, nodes, at, assigned }) => ({ kind, nodes, at, assigned })), later };
    const now = family.routes.find((one) => one.id === routeId(kid, ctx.day, subject));
    if (plain.steps.length === 0) return [];
    return now && JSON.stringify([now.steps, now.later]) === JSON.stringify([plain.steps, plain.later]) ? [] : saveRoute(ctx, kid, subject, plain);
  });
};
