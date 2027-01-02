// 预习：上课前先看看、试一试，不算学过，也不影响星星。规则见 PRD 6.17
import { assignTask, type ActionContext } from './actions.ts';
import type { Change } from './changes.ts';
import type { Family, Prep, TaskKind } from './family.ts';
import { bookOrder, type Graph } from './graph.ts';
import type { KidView, Reason } from './kid-view.ts';
import { foldProgress } from './progress.ts';

/** 一科最多同时有几个没预习的：多了就成了赶进度 */
export const PREP_MOST = 5;
/** 预习前一次最多先补几个 */
export const PREP_MEND = 3;

/**
 * 还没上课的预习，按学的先后排。知识点学过了（家长点了“学过了”，或者孩子自己点亮了）就不再列，所以不用另外记“上过课”。
 * 两台设备各布置过一次的只算一个，预习过的优先。
 */
export function openPreps(family: Family, graph: Graph, kid: string, star: KidView['star']): Prep[] {
  const found = new Map<string, Prep>();
  for (const one of family.preps) {
    if (one.kid !== kid || graph.byId.get(one.node)?.hidden !== false || star(one.node).state !== 'unlearned') continue;
    const known = found.get(one.node);
    if (!known || (known.doneAt === null && one.doneAt !== null)) found.set(one.node, one);
  }
  return graph.nodes.flatMap(({ id }) => found.get(id) ?? []);
}

/** 今天的路线里预习哪一个：一天一个。今天已经预习过的就是它，不再加 */
export const todayPrep = (preps: readonly Prep[], isToday: (at: number) => boolean): Prep | undefined =>
  preps.find(({ doneAt }) => doneAt !== null && isToday(doneAt)) ?? preps.find(({ doneAt }) => doneAt === null);

/** 布置预习。已经布置过的不重复 */
export const assignPreps = (ctx: ActionContext, family: Family, kid: string, nodes: readonly string[]): Change[] =>
  [...new Set(nodes)]
    .filter((node) => !family.preps.some((one) => one.kid === kid && one.node === node))
    .map((node) => ({ type: 'prep', id: ctx.newId(), kid, fields: { node, at: ctx.now, doneAt: null, doubt: '' } }));

const same = (family: Family, kid: string, node: string) => family.preps.filter((one) => one.kid === kid && one.node === node);

/** 撤回，包括别的设备上布置的同一个 */
export const cancelPrep = (family: Family, { kid, node }: { kid: string; node: string }): Change[] =>
  same(family, kid, node).map(({ id }) => ({ type: 'prep', id, kid, deleted: true }));

/**
 * 预习完了。doubt 是哪里没看懂，都看懂了是空的。再看一遍时能改。
 * 只写这一条：不写学习记录，所以星星不变；试做的题对错都不存。
 */
export const finishPrep = (ctx: ActionContext, family: Family, { kid, node, doubt }: { kid: string; node: string; doubt: string }): Change[] =>
  same(family, kid, node).map(({ id, doneAt }) => ({ type: 'prep', id, kid, fields: { doneAt: doneAt ?? ctx.now, doubt: doubt.trim() } }));

/** 上完课了：算学过，等着点亮，同时布置做题（没有题的布置讲一讲）。已经学过的不动 */
export function afterClass(ctx: ActionContext, family: Family, { kid, node, kind }: { kid: string; node: string; kind: TaskKind }): Change[] {
  if (foldProgress(family.events.filter((event) => event.kid === kid)).get(node)?.learned) return [];
  return [
    { type: 'event', id: ctx.newId(), kid, fields: { node, at: ctx.now, day: ctx.day, effect: 'set', learned: true, level: 0 } },
    ...assignTask(ctx, family, { kid, node, kind }),
  ];
}

export interface PrepCheck {
  /** 要先补的，和为什么。按学的先后排，最多 PREP_MEND 个 */
  mend: { id: string; reasons: Reason[] }[];
  /** 同一册里排在前面、也还没学的：最好一起预习 */
  together: string[];
}

/**
 * 预习这几个之前，要先会的牢不牢：没订正的错题、没点亮的、到时间该复习的（排着队的也算），前面几册里没学过的，都要先补。
 * 从近往远找，近的先补；这一处牢了，就不再往前翻。planned 是已经布置了预习的。
 */
export function checkPrep(graph: Graph, view: Pick<KidView, 'star' | 'openMistakes'>, nodes: readonly string[], planned: readonly string[] = []): PrepCheck {
  const seen = new Set([...nodes, ...planned]);
  const mend = new Map<string, Reason[]>();
  const together = new Set<string>();
  const queue = [...nodes];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    const book = bookOrder(graph.byId.get(id)!.book);
    for (const need of graph.byId.get(id)!.requires) {
      if (seen.has(need)) continue;
      seen.add(need);
      const star = view.star(need);
      if (star.state === 'unlearned' && bookOrder(graph.byId.get(need)!.book) === book) together.add(need);
      else {
        const reasons = shaky(view, need);
        if (reasons.length === 0) continue;
        mend.set(need, reasons);
      }
      if (star.state === 'unlearned' || star.state === 'ready') queue.push(need);
    }
  }
  const first = new Set([...mend.keys()].slice(0, PREP_MEND));
  const inOrder = (ids: ReadonlySet<string>) => graph.nodes.filter(({ id }) => ids.has(id)).map(({ id }) => id);
  return { mend: inOrder(first).map((id) => ({ id, reasons: mend.get(id)! })), together: inOrder(together) };
}

/** 为什么说它不牢；牢的是空的 */
function shaky(view: Pick<KidView, 'star' | 'openMistakes'>, id: string): Reason[] {
  const star = view.star(id);
  const count = view.openMistakes(id);
  return [
    ...(star.state === 'unlearned' || star.state === 'ready' ? [{ kind: star.state }] : []),
    ...(star.state === 'dim' ? [{ kind: 'dim' as const, daysOver: star.daysOver }] : star.state === 'lit' && star.queued ? [{ kind: 'dim' as const, daysOver: 0 }] : []),
    ...(count > 0 ? [{ kind: 'mistakes' as const, count, careless: 0 }] : []),
  ];
}
