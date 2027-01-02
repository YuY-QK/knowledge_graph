// 摸底：从一册书的知识点考起，答不上来就往前找，找出从哪里开始没学牢。规则见 PRD 6.9
import type { ActionContext } from './actions.ts';
import type { Change } from './changes.ts';
import type { Book, Subject } from './content.ts';
import type { Family, Kid, Placement, PlacementAnswer } from './family.ts';
import { ancestors, bookOrder, type Graph, type GraphNode } from './graph.ts';
import { START_LEVEL, type Progress, type StarState } from './progress.ts';
import { subjectGraph } from './subject.ts';

/** 一轮最多几道题：一、二年级坐不住，少一点 */
export const placementLimit = (grade: number): number => (grade <= 2 ? 12 : 20);

/** 没考过时，估计孩子会的可能性；前面已经有答不上来的，就低一些 */
const LIKELY = 0.7;
const DOUBTFUL = 0.5;

export interface PlacementState {
  /** 这次管到的知识点：那一册的，加上它们的全部前置。按图谱顺序 */
  scope: string[];
  /** 会的：考过的，和它们前面的 */
  known: ReadonlySet<string>;
  /** 考过，没答上来的 */
  weak: ReadonlySet<string>;
  /** 要先补好 weak 才学得会的，没有考 */
  later: ReadonlySet<string>;
  /** 还说不准的 */
  open: ReadonlySet<string>;
  /** 其中能考出来的个数；没有题的考不了 */
  left: number;
  /** 下一道考哪个知识点；没有了或到了上限是 null */
  next: string | null;
}

/** 这一册的知识点和它们的全部前置 */
export function placementScope(graph: Graph, book: Book): GraphNode[] {
  const order = bookOrder(book);
  const found = new Set<string>();
  for (const node of graph.nodes) {
    if (bookOrder(node.book) !== order) continue;
    found.add(node.id);
    for (const id of ancestors(graph, node.id)) found.add(id);
  }
  return graph.nodes.filter((node) => found.has(node.id));
}

/**
 * 一个知识点考到现在，会不会。
 * 自己填出来的对一道就算会；从选项里选的可能是猜的，要对两道。错一道可能是粗心，错两道才算不会。
 * 说“不会”的不用再考。没有别的题可换时，以最后一道为准。
 */
export function judgeAnswers(answers: readonly PlacementAnswer[]): 'known' | 'weak' | null {
  let right = 0;
  let wrong = 0;
  for (const { result, sure, final } of answers) {
    if (result === 'skip') return 'weak';
    if (result === 'right') right += sure ? 2 : 1;
    else wrong += 1;
    if (right >= 2) return 'known';
    if (wrong >= 2) return 'weak';
    if (final) return result === 'right' ? 'known' : 'weak';
  }
  return null;
}

/** 从答过的题算出现在知道什么、下一道考什么。只看记录，所以中途停下、换设备都能接着做 */
export function placementState(graph: Graph, { book, answers, limit }: Pick<Placement, 'book' | 'answers' | 'limit'>, canAsk: (node: GraphNode) => boolean): PlacementState {
  const nodes = placementScope(graph, book);
  const scope = nodes.map((node) => node.id);
  const before = new Map(scope.map((id) => [id, ancestors(graph, id)]));
  const after = new Map(scope.map((id) => [id, new Set<string>()]));
  for (const [id, list] of before) for (const one of list) after.get(one)?.add(id);

  const known = new Set<string>();
  const weak = new Set<string>();
  const later = new Set<string>();
  const asked = new Map<string, PlacementAnswer[]>();
  let pending: string | null = null;
  for (const answer of answers) {
    const id = answer.node;
    // 考过以后又删掉或藏起来的
    if (!before.has(id)) continue;
    asked.set(id, [...(asked.get(id) ?? []), answer]);
    const result = judgeAnswers(asked.get(id)!);
    pending = result === null ? id : null;
    if (result === 'known') {
      for (const one of [id, ...before.get(id)!]) {
        if (weak.has(one)) continue;
        known.add(one);
        later.delete(one);
      }
    }
    if (result === 'weak') {
      weak.add(id);
      known.delete(id);
      later.delete(id);
      for (const one of after.get(id)!) if (!known.has(one) && !weak.has(one)) later.add(one);
    }
  }

  const open = new Set(scope.filter((id) => !known.has(id) && !weak.has(id) && !later.has(id)));
  const waiting = nodes.filter((node) => open.has(node.id) && canAsk(node));
  const doubtful = new Set([...weak].flatMap((id) => [...before.get(id)!]));
  const next = (): string | null => {
    if (answers.length >= limit || waiting.length === 0) return null;
    if (pending !== null && waiting.some((node) => node.id === pending)) return pending;
    // 已经有答不上来的，先把它前面的查清楚
    const behind = waiting.filter((node) => doubtful.has(node.id));
    const count = (ids: ReadonlySet<string>) => [...ids].filter((id) => open.has(id)).length;
    let best: { id: string; score: number } | undefined;
    for (const { id } of behind.length > 0 ? behind : waiting) {
      // 答对了前面的都不用考，答错了后面的都不用考：挑一道答完以后能少考最多的
      const chance = doubtful.has(id) ? DOUBTFUL : LIKELY;
      const score = chance * Math.log2(2 + count(before.get(id)!)) + (1 - chance) * Math.log2(2 + count(after.get(id)!));
      if (!best || score >= best.score) best = { id, score };
    }
    return best!.id;
  };
  return { scope, known, weak, later, open, left: waiting.length, next: next() };
}

/** 没学牢的里面，前面没有别的没学牢的：从这几个补起 */
export const placementRoots = (graph: Graph, weak: ReadonlySet<string>): string[] =>
  graph.nodes.filter(({ id }) => weak.has(id) && ![...ancestors(graph, id)].some((one) => weak.has(one))).map(({ id }) => id);

/** 默认从哪一册考起：本年级开始学了的那一册；还没开始，就是前一年级的最后一册 */
export function placementBook(graph: Graph, grade: number, progress: ReadonlyMap<string, Progress>): Book | null {
  const own = graph.nodes.filter((node) => node.book.grade <= grade);
  const started = own.findLast((node) => node.book.grade === grade && progress.get(node.id)?.learned);
  return (started ?? own.findLast((node) => node.book.grade < grade) ?? own[0] ?? graph.nodes[0])?.book ?? null;
}

/** 没做完的一次。每个学科各算各的；不写学科就是哪一科都算 */
export const openPlacement = (family: Family, kid: string, subject?: Subject): Placement | undefined =>
  family.placements.findLast((one) => one.kid === kid && one.doneAt === null && (subject === undefined || one.subject === subject));

/** 最近做完的一次 */
export const lastPlacement = (family: Family, kid: string): Placement | undefined =>
  family.placements.filter((one) => one.kid === kid && one.doneAt !== null).sort((a, b) => a.doneAt! - b.doneAt!).at(-1);

/** 布置摸底。这个学科已经有没做完的就不重复布置 */
export function startPlacement(
  ctx: ActionContext, family: Family, { kid, book, subject }: { kid: Pick<Kid, 'id' | 'grade'>; book: Book; subject: Subject },
): Change[] {
  if (openPlacement(family, kid.id, subject)) return [];
  const fields = { subject, grade: book.grade, term: book.term, limit: placementLimit(kid.grade), answers: [], at: ctx.now, doneAt: null, appliedAt: null };
  return [{ type: 'placement', id: ctx.newId(), kid: kid.id, fields }];
}

const find = (family: Family, id: string) => family.placements.find((one) => one.id === id);

/** 答完一道就存，中途关掉也不丢。没有下一道了就算做完 */
export function answerPlacement(
  ctx: ActionContext, family: Family, graph: Graph, canAsk: (node: GraphNode) => boolean, { id, answer }: { id: string; answer: PlacementAnswer },
): Change[] {
  const placement = find(family, id);
  if (!placement || placement.doneAt !== null) return [];
  const answers = [...placement.answers, answer];
  const done = placementState(subjectGraph(graph, placement.subject), { ...placement, answers }, canAsk).next === null;
  return [{ type: 'placement', id, kid: placement.kid, fields: { answers: answers.map((one) => ({ ...one })), ...(done && { doneAt: ctx.now }) } }];
}

/** 不往下做了，用已经答的算结果 */
export function endPlacement(ctx: ActionContext, family: Family, id: string): Change[] {
  const placement = find(family, id);
  return placement && placement.doneAt === null ? [{ type: 'placement', id, kid: placement.kid, fields: { doneAt: ctx.now } }] : [];
}

/** 还有说不准的，再加一轮题接着做。更新过星星的不能再接：那以后孩子可能又练过了 */
export function extendPlacement(family: Family, kid: Pick<Kid, 'id' | 'grade'>, id: string): Change[] {
  const placement = find(family, id);
  if (!placement || placement.doneAt === null || placement.appliedAt !== null || openPlacement(family, kid.id, placement.subject)) return [];
  return [{ type: 'placement', id, kid: kid.id, fields: { limit: placement.answers.length + placementLimit(kid.grade), doneAt: null } }];
}

export function deletePlacement(family: Family, id: string): Change[] {
  const placement = find(family, id);
  return placement ? [{ type: 'placement', id, kid: placement.kid, deleted: true }] : [];
}

/** 会的知识点从第几级开始：学得越早记得越牢，隔得越久 */
const knownLevel = (kidGrade: number, nodeGrade: number): number => Math.min(START_LEVEL, 3 + Math.max(0, kidGrade - nodeGrade));

export interface StarChange {
  node: string;
  learned: boolean;
  level: number;
}

/**
 * 按结果，哪些星星要变：
 * 会的没亮就点亮；没学牢的变成待点亮，本来就没学、又说不会的不动；说不准的、后面的都不动。
 * except 是家长说不算的。摸底以后孩子自己又做题点亮的，以后来的为准。
 */
export function placementStars(
  graph: Graph, kid: Pick<Kid, 'grade'>, placement: Pick<Placement, 'answers' | 'doneAt'>, { known, weak }: Pick<PlacementState, 'known' | 'weak'>,
  star: (id: string) => StarState, progress: ReadonlyMap<string, Progress>, except: ReadonlySet<string> = new Set(),
): StarChange[] {
  const tried = new Set(placement.answers.filter(({ result }) => result !== 'skip').map(({ node }) => node));
  return graph.nodes.flatMap(({ id, book }): StarChange[] => {
    const now = star(id);
    const { state } = now;
    const before = progress.get(id);
    if (except.has(id) || (before && placement.doneAt !== null && before.last > placement.doneAt)) return [];
    // 排着队等复习的，这次考过了就算复习过
    if (known.has(id) && (now.state !== 'lit' || now.queued)) return [{ node: id, learned: true, level: Math.max(knownLevel(kid.grade, book.grade), before?.level ?? 0) }];
    if (weak.has(id) && (state === 'lit' || state === 'dim' || (state === 'unlearned' && tried.has(id)))) return [{ node: id, learned: true, level: 0 }];
    return [];
  });
}

/** 家长看过结果，更新星星 */
export function applyPlacement(ctx: ActionContext, family: Family, id: string, stars: readonly StarChange[]): Change[] {
  const placement = find(family, id);
  if (!placement || placement.doneAt === null || placement.appliedAt !== null) return [];
  const { kid } = placement;
  return [
    ...stars.map(({ node, learned, level }): Change => ({ type: 'event', id: ctx.newId(), kid, fields: { node, at: ctx.now, day: ctx.day, effect: 'set', learned, level } })),
    { type: 'placement', id, kid, fields: { appliedAt: ctx.now } },
  ];
}
