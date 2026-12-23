import { ownTemplate, type Book, type NodeDoc, type NodePatch, type QuestionDoc, type TemplateDoc } from './content.ts';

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
  /** 自己出的题，按先后排好 */
  questions: QuestionDoc[];
  /** 用到的自己做的模板 */
  templates: TemplateDoc[];
}

/** 整理图谱时没有采用的前置，用来提示家长 */
export interface GraphIssue {
  kind: 'missing' | 'later' | 'cycle';
  node: string;
  requires: string;
}

export interface Graph {
  /** 没藏起来的知识点，按册别和先后排好 */
  nodes: GraphNode[];
  /** 包含藏起来的 */
  byId: ReadonlyMap<string, GraphNode>;
  issues: GraphIssue[];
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

/**
 * 预置内容加上家长的改动，得到真正使用的图谱。
 * 结果只取决于内容，和改动的先后无关，每台设备算出来一样。
 */
export function buildGraph(
  preset: readonly NodeDoc[], patches: readonly NodePatch[], questions: readonly QuestionDoc[] = [], templates: readonly TemplateDoc[] = [],
): Graph {
  const byId = new Map<string, GraphNode>();
  const patchOf = new Map(patches.map((patch) => [patch.id, patch]));
  const add = (doc: NodeDoc, patch: NodePatch | undefined, custom: boolean) => {
    const merged = { ...doc, ...patch?.fields, id: doc.id };
    byId.set(doc.id, {
      ...merged,
      declaredRequires: merged.requires,
      hidden: patch?.hidden ?? false,
      custom,
      changed: custom || patch?.hidden === true || Object.keys(patch?.fields ?? {}).some((key) => key !== 'order'),
      original: custom ? null : doc,
      questions: [],
      templates: templates.filter(({ id }) => merged.quizzes.some((quiz) => quiz.template === ownTemplate(id))),
    });
  };
  preset.forEach((doc, index) => add({ order: index, ...doc }, patchOf.get(doc.id), false));
  const added = patches.filter((patch) => !byId.has(patch.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const patch of added) add({ ...NEW_NODE, id: patch.id }, patch, true);
  for (const question of [...questions].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))) {
    byId.get(question.node)?.questions.push(question);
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
  return { nodes, byId, issues };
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
export function requireProblem(graph: Graph, node: { id: string; book: Book }, requires: string): GraphIssue['kind'] | null {
  const target = graph.byId.get(requires);
  if (!target) return 'missing';
  if (bookOrder(target.book) > bookOrder(node.book)) return 'later';
  if (requires === node.id || ancestors(graph, requires).has(node.id)) return 'cycle';
  return null;
}
