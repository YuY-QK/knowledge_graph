import { ownTemplate, type Book, type GivenQuestion, type NodeDoc, type NodePatch, type QuestionDoc, type QuizSpec, type TemplateDoc } from './content.ts';
import type { Family } from './family.ts';
import { subjectOf } from './subject.ts';

export interface GraphNode extends NodeDoc {
  /** 资料里写的前置；requires 是整理后真正生效的 */
  declaredRequires: string[];
  hidden: boolean;
  /** 家长新建的 */
  custom: boolean;
  /** 家长改过或新建的；只换过先后的不算 */
  changed: boolean;
  /** 预置的原文；自己新建的没有 */
  original: NodeDoc | null;
  /** 家长自己加的、后来自带的内容里也有了的：对应的自带编号 */
  twinOf: string | null;
  /** 自己出的题，按先后排好 */
  questions: QuestionDoc[];
  /** 会用到的自带的题：去掉了家长不用的，和自己出的一样的 */
  given: GivenQuestion[];
  /** 用到的自己做的模板 */
  templates: TemplateDoc[];
}

/** 整理图谱时没有采用的前置，用来提示家长 */
export interface GraphIssue {
  /** subject：前置是别的学科的 */
  kind: 'missing' | 'later' | 'cycle' | 'subject';
  node: string;
  requires: string;
}

export interface Graph {
  /** 没藏起来的知识点，按册别和先后排好 */
  nodes: GraphNode[];
  /** 包含藏起来的 */
  byId: ReadonlyMap<string, GraphNode>;
  issues: GraphIssue[];
  /** 自带的知识点现在用的编号：以前自己加过同一个的，用那时的 */
  idOf: ReadonlyMap<string, string>;
}

/** 册别的先后，越大越晚学 */
export const bookOrder = (book: Book): number => book.grade * 2 + book.term;

const NEW_NODE: Omit<NodeDoc, 'id'> = {
  title: '',
  book: { grade: 1, term: 1 },
  requires: [],
  summary: '',
  example: '',
  keyPoints: [],
  quizzes: [],
};

const sameQuestion = ({ prompt, answer }: { prompt: string; answer: string }) => `${prompt}\n${answer}`;

/**
 * 家长以前自己加的（比如导入表格加的）知识点，后来自带的内容里也有了：名字和册别都一样的算同一个。
 * 留家长的编号，孩子的进度、错题都跟着它；没写的地方用自带的。idOf 是自带的编号换成了什么。
 */
/** 以前自己加、后来认出是自带的知识点，这几项空着就用自带的 */
export const FILLED = ['summary', 'example', 'keyPoints', 'requires', 'quizzes'] as const;

function adopt(preset: readonly NodeDoc[], patches: readonly NodePatch[]): { docs: NodeDoc[]; idOf: Map<string, string> } {
  const known = new Set(preset.map(({ id }) => id));
  const key = (title: string, book: Book, subject: NodeDoc['subject']) => `${subjectOf({ subject })}/${bookOrder(book)}/${title}`;
  const added = new Map<string, string>();
  const idOf = new Map<string, string>();
  for (const { id, fields, of } of [...patches].sort((a, b) => (a.id < b.id ? 1 : -1))) {
    if (known.has(id)) continue;
    if (of !== undefined) idOf.set(of, id);
    else if (fields.title && fields.book) added.set(key(fields.title, fields.book, fields.subject), id);
  }
  for (const { id, title, book, subject } of preset) {
    const twin = added.get(key(title, book, subject));
    if (twin && !idOf.has(id)) idOf.set(id, twin);
  }
  return { docs: preset.map((doc) => (idOf.has(doc.id) ? { ...doc, id: idOf.get(doc.id)! } : doc)), idOf };
}

/**
 * 预置内容加上家长的改动，得到真正使用的图谱。
 * 结果只取决于内容，和改动的先后无关，每台设备算出来一样。
 */
export function buildGraph(
  preset: readonly NodeDoc[], patches: readonly NodePatch[], questions: readonly QuestionDoc[] = [], templates: readonly TemplateDoc[] = [],
): Graph {
  const byId = new Map<string, GraphNode>();
  const patchOf = new Map(patches.map((patch) => [patch.id, patch]));
  const { docs, idOf } = adopt(preset, patches);
  const presetOf = new Map([...idOf].map(([of, id]) => [id, of]));
  const now = (id: string) => idOf.get(id) ?? id;
  const moved = (quiz: QuizSpec): QuizSpec =>
    quiz.mistakes ? { ...quiz, mistakes: Object.fromEntries(Object.entries(quiz.mistakes).map(([key, { root, confusedWith }]) => [key, { ...(root && { root: now(root) }), ...(confusedWith && { confusedWith: now(confusedWith) }) }])) } : quiz;
  const add = (doc: NodeDoc, patch: NodePatch | undefined, custom: boolean) => {
    const twin = presetOf.has(doc.id);
    // 导入的表格里空着的，用自带的。后来在应用里改过的（记了 of）不补：空的就是家长去掉的
    const blank = (key: string, value: unknown) => twin && patch?.of === undefined && FILLED.some((one) => one === key) && (value as string | unknown[]).length === 0;
    const fields = Object.fromEntries(Object.entries(patch?.fields ?? {}).filter(([key, value]) => !blank(key, value)));
    const merged: NodeDoc = { ...doc, ...fields, id: doc.id };
    // 例题换了，原来的图就对不上了
    if (merged.example !== doc.example) delete merged.exampleFigure;
    if (!custom) {
      // 换到别的册就不算这个单元的了
      merged.book = bookOrder(merged.book) === bookOrder(doc.book) ? { ...merged.book, ...(doc.book.unit && { unit: doc.book.unit }) } : merged.book;
      // 以前记的是整页，现在一页分成了几个操作台，用自带的配对
      if (merged.lab && !merged.lab.includes('/')) {
        delete merged.lab;
        if (doc.lab) merged.lab = doc.lab;
      }
    }
    merged.requires = [...new Set(merged.requires.map(now))].filter((need) => need !== doc.id);
    if (idOf.size) merged.quizzes = merged.quizzes.map(moved);
    byId.set(doc.id, {
      ...merged,
      declaredRequires: merged.requires,
      hidden: patch?.hidden ?? false,
      custom,
      changed: custom || patch?.hidden === true || Object.keys(patch?.fields ?? {}).some((key) => key !== 'order'),
      original: custom ? null : doc,
      twinOf: presetOf.get(doc.id) ?? null,
      questions: [],
      given: [],
      templates: templates.filter(({ id }) => merged.quizzes.some((quiz) => quiz.template === ownTemplate(id))),
    });
  };
  docs.forEach((doc, index) => add({ order: index, ...doc }, patchOf.get(doc.id), false));
  // 没有名字的，是对已经不在的自带知识点的改动
  const added = patches.filter((patch) => patch.fields.title && !byId.has(patch.id) && !idOf.has(patch.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const patch of added) add({ ...NEW_NODE, id: patch.id }, patch, true);
  for (const question of [...questions].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))) {
    byId.get(now(question.node))?.questions.push(question);
  }
  for (const node of byId.values()) {
    const own = new Set(node.questions.map(sameQuestion));
    node.given = (node.original?.given ?? []).filter((question) => !node.dropped?.includes(question.id) && !own.has(sameQuestion(question)));
  }

  const issues: GraphIssue[] = [];
  // 先按册、再按先后，藏起来的不影响别人的先后。排序是稳定的：没写先后的按编号排在最后
  const orderOf = (node: GraphNode) => node.order ?? Number.MAX_SAFE_INTEGER;
  const all = [...byId.values()].sort((a, b) => Number(a.hidden) - Number(b.hidden) || bookOrder(a.book) - bookOrder(b.book) || orderOf(a) - orderOf(b));

  // 前置被藏起来时，接到它自己的前置上
  const through = (id: string, seen: Set<string>): string[] => {
    const node = byId.get(id);
    if (!node || seen.has(id)) return [];
    seen.add(id);
    return node.hidden ? node.declaredRequires.flatMap((next) => through(next, seen)) : [id];
  };
  for (const node of all) {
    for (const id of node.declaredRequires) if (!byId.has(id)) issues.push({ kind: 'missing', node: node.id, requires: id });
    const found = new Set(node.declaredRequires.flatMap((id) => through(id, new Set([node.id]))));
    node.requires = [...found].filter((id) => {
      // 每个学科是单独的一张图，找根源不跨学科
      if (subjectOf(byId.get(id)!) !== subjectOf(node)) {
        issues.push({ kind: 'subject', node: node.id, requires: id });
        return false;
      }
      if (bookOrder(byId.get(id)!.book) <= bookOrder(node.book)) return true;
      issues.push({ kind: 'later', node: node.id, requires: id });
      return false;
    });
  }

  // 深度优先，遇到绕圈的前置就断开；顺便得到“前置在前”的顺序
  const state = new Map<string, 'visiting' | 'done'>();
  const ordered: GraphNode[] = [];
  const visit = (node: GraphNode) => {
    state.set(node.id, 'visiting');
    node.requires = node.requires.filter((id) => {
      if (state.get(id) === 'visiting') {
        issues.push({ kind: 'cycle', node: node.id, requires: id });
        return false;
      }
      if (!state.has(id)) visit(byId.get(id)!);
      return true;
    });
    state.set(node.id, 'done');
    ordered.push(node);
  };
  for (const node of all) if (!state.has(node.id)) visit(node);

  const nodes = ordered.filter((node) => !node.hidden).sort((a, b) => bookOrder(a.book) - bookOrder(b.book));
  return { nodes, byId, issues, idOf };
}

/** 同一个知识点有过两个编号时，把学习记录都算到现在用的那个上 */
export function settle(family: Family, { idOf }: Graph): Family {
  if (idOf.size === 0) return family;
  const now = (id: string) => idOf.get(id) ?? id;
  const moved = <T extends { node: string }>(all: readonly T[]): T[] => all.map((one) => (idOf.has(one.node) ? { ...one, node: now(one.node) } : one));
  return {
    ...family,
    events: moved(family.events), tasks: moved(family.tasks), mistakes: moved(family.mistakes), explanations: moved(family.explanations),
    preps: moved(family.preps), notes: moved(family.notes), questions: moved(family.questions),
    placements: family.placements.map((one) => ({ ...one, answers: moved(one.answers) })),
    routes: family.routes.map((one) => ({ ...one, steps: one.steps.map((step) => ({ ...step, nodes: step.nodes.map(now) })) })),
    links: family.links.map((link) => ({ ...link, from: now(link.from), to: now(link.to) })),
  };
}

/** 学它之前要会的全部知识点，一直追到最早 */
export function ancestors(graph: Graph, id: string): Set<string> {
  const found = new Set<string>();
  const queue = [id];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    for (const parent of graph.byId.get(next)?.requires ?? []) {
      if (!found.has(parent)) {
        found.add(parent);
        queue.push(parent);
      }
    }
  }
  return found;
}

/** 能不能把 requires 设成 node 的前置；book 是 node 打算放的册别 */
export function requireProblem(graph: Graph, node: { id: string; book: Book; subject?: NodeDoc['subject'] }, requires: string): GraphIssue['kind'] | null {
  const target = graph.byId.get(requires);
  if (!target) return 'missing';
  if (subjectOf(target) !== subjectOf(node)) return 'subject';
  if (bookOrder(target.book) > bookOrder(node.book)) return 'later';
  if (requires === node.id || ancestors(graph, requires).has(node.id)) return 'cycle';
  return null;
}
