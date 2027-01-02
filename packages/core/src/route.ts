// 今天的路线：把今天该做的排成几步，一步一步做。规则见 PRD 6.13
import type { Change } from './changes.ts';
import type { ActionContext } from './actions.ts';
import type { Subject } from './content.ts';
import type { Family, Task } from './family.ts';
import type { KidView } from './kid-view.ts';
import { MIXED_NODES } from './review.ts';

/** 摸底；复习今天轮到的；补错题；学新的或点亮学过的；讲给家长听；预习。预习不存进路线，每次现算 */
export type RouteKind = 'placement' | 'review' | 'mend' | 'learn' | 'explain' | 'prep';

export interface RouteStep {
  kind: RouteKind;
  /** 摸底时是空的；只有复习会有好几个 */
  nodes: string[];
  /** 排进来的时间，在这以后做的才算 */
  at: number;
  /** 家长布置的 */
  assigned: boolean;
}

/** 一个孩子一天一科一条，点第一次“开始”时存下，当天不再重排 */
export interface Route {
  id: string;
  kid: string;
  subject: Subject;
  day: string;
  steps: RouteStep[];
  /** 当时排不下、留着的任务 */
  later: string[];
}

/** 一天最多排几步 */
export const ROUTE_STEPS = 4;

export const routeId = (kid: string, day: string, subject: Subject): string => `${kid}/${day}/${subject}`;

export interface RouteInput {
  view: Pick<KidView, 'visible' | 'today' | 'daily' | 'star' | 'openMistakes' | 'reviewList'>;
  /** 这个孩子没做完的任务，先布置的在前 */
  tasks: readonly Task[];
  /** 有没做完的摸底 */
  placement: boolean;
  /** 有题可做 */
  usable: (id: string) => boolean;
  /** 除了 used，下一颗该点亮或该学的 */
  next: (used: ReadonlySet<string>) => string | undefined;
  /** 有讲好了还没评价的：先不再排“讲给家长听”，免得家长攒一堆 */
  waiting: boolean;
  /** 今天预习哪一个，没有就不写 */
  prep?: string | undefined;
  now: number;
}

/** 这一步要找的东西没了（藏起来、删掉了）就不再列 */
export interface ResumeInput extends RouteInput {
  exists: (id: string) => boolean;
}

const ORDER: RouteKind[] = ['placement', 'review', 'mend', 'learn', 'explain'];

/** 预习排在最后，给它留一个位置。摸底那天不排 */
const prepStep = ({ prep, now }: Pick<RouteInput, 'prep' | 'now'>, steps: readonly RouteStep[]): RouteStep[] =>
  prep === undefined || steps.some(({ kind }) => kind === 'placement') ? [] : [{ kind: 'prep', nodes: [prep], at: now, assigned: true }];

/** 把家长布置的排成几步：有错题的先补，学过的混着复习，没学的和要讲的各算一步 */
export function assignedSteps({ view, tasks, usable, now }: Pick<RouteInput, 'view' | 'tasks' | 'usable' | 'now'>): RouteStep[] {
  const pick = (kind: Task['kind']) => [...new Set(tasks.filter((task) => task.kind === kind).map(({ node }) => node))];
  const step = (kind: RouteKind, nodes: string[]): RouteStep => ({ kind, nodes, at: now, assigned: true });
  const quiz = pick('quiz').filter(usable);
  const fresh = quiz.filter((id) => view.star(id).state === 'unlearned' && view.openMistakes(id) === 0);
  const mend = quiz.find((id) => view.openMistakes(id) > 0);
  const review = quiz.filter((id) => id !== mend && !fresh.includes(id));
  const groups = Array.from({ length: Math.ceil(review.length / MIXED_NODES) }, (_, i) => review.slice(i * MIXED_NODES, (i + 1) * MIXED_NODES));
  return [
    ...groups.map((nodes) => step('review', nodes)),
    ...(mend === undefined ? [] : [step('mend', [mend])]),
    ...fresh.map((id) => step('learn', [id])),
    ...pick('explain').map((id) => step('explain', [id])),
  ];
}

/** 排今天的几步：家长布置的先排进去，有空位再补上预习、今天轮到复习的、错题、新的、讲一讲，每样最多一步 */
export function planRoute(input: RouteInput): { steps: RouteStep[]; later: string[] } {
  const { view, tasks, placement, usable, next, waiting, now } = input;
  const auto = (kind: RouteKind, nodes: string[]): RouteStep => ({ kind, nodes, at: now, assigned: false });
  const steps = [...(placement ? [auto('placement', [])] : []), ...assignedSteps(input)].slice(0, ROUTE_STEPS);
  const later = uncovered(tasks, steps).map(({ id }) => id);
  const ahead = prepStep(input, steps);
  const used = new Set([...steps, ...ahead].flatMap(({ nodes }) => nodes));
  const lacks = (kind: RouteKind) => steps.length < ROUTE_STEPS - ahead.length && !steps.some((step) => step.kind === kind);

  // 摸底本身题就不少，那天不再自动加别的
  if (!placement) {
    const list = view.reviewList().map(({ id }) => id).filter(usable);
    // 没标学过、但记了错题的不在清单里，也要补
    const wrong = [...list, ...view.visible.filter(usable)].find((id) => view.openMistakes(id) > 0 && !used.has(id));
    const due = view.today.filter((id) => usable(id) && !used.has(id) && view.openMistakes(id) === 0);
    const review = steps.find(({ kind }) => kind === 'review');
    if (review) review.nodes = [...review.nodes, ...due.slice(0, Math.max(0, view.daily - review.nodes.length))];
    else if (due.length > 0 && lacks('review')) steps.push(auto('review', due));
    if (wrong !== undefined && lacks('mend')) steps.push(auto('mend', [wrong]));
    steps.forEach(({ nodes }) => nodes.forEach((id) => used.add(id)));
    const star = lacks('learn') ? next(used) : undefined;
    if (star !== undefined) steps.push(auto('learn', [star]));
    // 讲今天刚学的或刚补的，趁热讲清楚
    const told = steps.find(({ kind }) => kind === 'learn') ?? steps.find(({ kind }) => kind === 'mend');
    if (told && !waiting && lacks('explain')) steps.push(auto('explain', [told.nodes[0]!]));
  }
  return { steps: [...steps.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)), ...ahead].slice(0, ROUTE_STEPS), later };
}

/** 哪几个任务不在这些步骤里 */
export const uncovered = (tasks: readonly Task[], steps: readonly RouteStep[]): Task[] =>
  tasks.filter((task) => !steps.some(({ kind, nodes }) => (task.kind === 'explain') === (kind === 'explain') && nodes.includes(task.node)));

/** 这一步还剩哪几个知识点没做；摸底看 stepDone */
export function stepLeft(family: Family, kid: string, { kind, nodes, at }: RouteStep, usable: (id: string) => boolean): string[] {
  const told = (id: string) => family.explanations.some((one) => one.kid === kid && one.node === id && one.at >= at);
  // 评价讲解也会记一条学习记录，不算做了题
  const did = (id: string) => family.events.some((one) => one.kid === kid && one.node === id && one.at >= at && one.effect.type !== 'set' && !one.id.startsWith('explain-'));
  if (kind === 'explain') return nodes.filter((id) => !told(id));
  if (kind === 'prep') return nodes.filter((id) => !family.preps.some((one) => one.kid === kid && one.node === id && one.doneAt !== null));
  // 没有题的，学完讲一讲就算；复习的几个里，题后来没了的不卡住
  if (kind === 'learn') return nodes.filter((id) => !did(id) && (usable(id) || !told(id)));
  if (kind === 'mend') return nodes.filter((id) => usable(id) && !did(id) && family.mistakes.some((one) => one.kid === kid && one.node === id && one.fixedAt === null));
  return nodes.filter((id) => usable(id) && !did(id));
}

/** 做完就算，不管过没过：没过的会在以后的路线里再排 */
export const stepDone = (family: Family, kid: string, step: RouteStep, usable: (id: string) => boolean): boolean =>
  step.kind === 'placement' ? !family.placements.some((one) => one.kid === kid && one.doneAt === null) : stepLeft(family, kid, step, usable).length === 0;

/**
 * 接着走今天存下的路线：撤回了还没做的不再列；家长后来又布置的排在后面，
 * 超过 ROUTE_STEPS 步就先让出自动排的，再放不下的留到以后。预习跟在最后，挤不进就明天再说。
 */
export function resumeRoute(stored: Pick<Route, 'steps' | 'later'>, family: Family, kid: string, input: ResumeInput): Pick<Route, 'steps' | 'later'> {
  const { tasks, usable, exists, now } = input;
  const done = (step: RouteStep) => stepDone(family, kid, step, usable);
  const untouched = (step: RouteStep) => !done(step) && stepLeft(family, kid, step, usable).length === step.nodes.length;
  const steps = stored.steps
    .map((step) => ({ ...step, nodes: step.nodes.filter(exists) }))
    .filter((step) => step.kind === 'placement' || step.nodes.length > 0)
    .filter((step) => !step.assigned || !untouched(step) || tasks.some((task) => uncovered([task], [step]).length === 0));
  const open = steps.filter((step) => !done(step));
  const fresh = uncovered(tasks, open).filter(({ id }) => !stored.later.includes(id));
  const all = [
    ...steps,
    ...(input.placement && !open.some(({ kind }) => kind === 'placement') ? [{ kind: 'placement' as const, nodes: [], at: now, assigned: false }] : []),
    ...assignedSteps({ ...input, tasks: fresh }),
  ];
  const ahead = prepStep(input, all);
  while (all.length > ROUTE_STEPS - ahead.length) {
    const spare = all.findLastIndex((step) => !step.assigned && step.kind !== 'placement' && untouched(step));
    if (spare < 0) break;
    all.splice(spare, 1);
  }
  const kept = all.slice(0, ROUTE_STEPS);
  return { steps: [...kept, ...ahead].slice(0, ROUTE_STEPS), later: [...stored.later, ...uncovered(fresh, kept).map(({ id }) => id)] };
}

export const saveRoute = (ctx: ActionContext, kid: string, subject: Subject, { steps, later }: Pick<Route, 'steps' | 'later'>): Change[] => [
  { type: 'route', id: routeId(kid, ctx.day, subject), kid, fields: { subject, day: ctx.day, later, steps: steps.map((step) => ({ ...step })) } },
];
