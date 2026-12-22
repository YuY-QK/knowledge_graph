import { bookOrder, type Graph } from './graph.ts';
import { FADING, starState, type Pace, type Progress, type StarState } from './progress.ts';

export interface OpenMistake {
  node: string;
  /** 做错的题指向的更早的知识点 */
  root?: string;
}

export interface KidViewInput {
  graph: Graph;
  grade: number;
  progress: ReadonlyMap<string, Progress>;
  /** 这个孩子还没订正的错题 */
  mistakes: readonly OpenMistake[];
  pace: Pace;
  now: number;
}

export type Reason =
  | { kind: 'unlearned' }
  | { kind: 'ready' }
  | { kind: 'dim'; daysOver: number }
  | { kind: 'fading'; daysLeft: number }
  | { kind: 'mistakes'; count: number }
  /** 做错的题像是这里没弄懂 */
  | { kind: 'hinted' }
  /** 可能是 node 出错的根源 */
  | { kind: 'rootOf'; node: string };

export interface RootCause {
  id: string;
  /** 从出错的知识点走到这里的路径，两头都包含 */
  path: string[];
  score: number;
  reasons: Reason[];
}

export interface ReviewItem {
  id: string;
  score: number;
  reasons: Reason[];
}

export interface KidView {
  /** 能看到的知识点，按图谱顺序 */
  visible: string[];
  star(id: string): StarState;
  openMistakes(id: string): number;
  roots(id: string): RootCause[];
  reviewList(): ReviewItem[];
}

const MAX_ROOTS = 4;

/** 图谱里最接近的年级：本年级还没有内容时，显示到有内容的最高一级 */
export function scopeGrade(graph: Graph, grade: number): number {
  return Math.max(1, ...graph.nodes.map((node) => node.book.grade).filter((g) => g <= grade));
}

/** 星图上画哪些：平时能看到的，加上正在看的那一册、它的全部前置和紧接着的下一步 */
export function mapNodes(graph: Graph, visible: readonly string[], book: number): string[] {
  const found = new Set(visible);
  const picked = graph.nodes.filter((node) => bookOrder(node.book) === book);
  const add = (id: string) => {
    if (graph.byId.get(id)?.hidden === false) found.add(id);
    graph.byId.get(id)!.requires.forEach(add);
  };
  picked.forEach((node) => add(node.id));
  const own = new Set(picked.map((node) => node.id));
  for (const node of graph.nodes) if (node.requires.some((id) => own.has(id))) found.add(node.id);
  return graph.nodes.filter((node) => found.has(node.id)).map((node) => node.id);
}

/** 一个孩子眼里的星图：状态、可见范围、根源和待复习清单，规则见 PRD 第 6 节 */
export function createKidView({ graph, grade, progress, mistakes, pace, now }: KidViewInput): KidView {
  const shown = (id: string) => graph.byId.get(id)?.hidden === false;
  const open = mistakes.filter((mistake) => shown(mistake.node));
  const counts = new Map<string, number>();
  for (const { node } of open) counts.set(node, (counts.get(node) ?? 0) + 1);

  const star = (id: string) => starState(progress.get(id), pace, now);
  const openMistakes = (id: string) => counts.get(id) ?? 0;
  const visible = visibleNodes();

  function visibleNodes(): string[] {
    const found = new Set<string>();
    const add = (id: string) => {
      if (found.has(id) || !shown(id)) return;
      found.add(id);
      graph.byId.get(id)!.requires.forEach(add);
    };
    const scope = scopeGrade(graph, grade);
    const current = new Set(graph.nodes.filter((node) => node.book.grade === scope).map((node) => node.id));
    current.forEach(add);
    for (const [id, { learned }] of progress) if (learned) add(id);
    for (const { node } of open) add(node);
    for (const node of graph.nodes) if (node.custom && node.book.grade <= grade) add(node.id);
    // 本年级学完紧接着的下一步
    for (const node of graph.nodes) if (node.requires.some((id) => current.has(id))) found.add(node.id);
    return graph.nodes.filter((node) => found.has(node.id)).map((node) => node.id);
  }

  function judge(id: string): { score: number; reasons: Reason[] } {
    const reasons: Reason[] = [];
    let score = 0;
    const current = star(id);
    if (current.state === 'unlearned') {
      score += 3;
      reasons.push({ kind: 'unlearned' });
    } else if (current.state === 'dim') {
      score += 2;
      reasons.push({ kind: 'dim', daysOver: current.daysOver });
    } else if (current.state === 'ready') {
      score += 1;
      reasons.push({ kind: 'ready' });
    } else if (current.glow < FADING) {
      score += 1;
      reasons.push({ kind: 'fading', daysLeft: current.daysLeft });
    }
    const count = openMistakes(id);
    if (count > 0) {
      score += 2 * count;
      reasons.push({ kind: 'mistakes', count });
    }
    return { score, reasons };
  }

  function roots(id: string): RootCause[] {
    const hinted = new Set(open.filter((m) => m.node === id && m.root !== undefined).map((m) => m.root));
    const found: RootCause[] = [];
    const seen = new Set([id]);
    const queue: string[][] = [[id]];
    // 一层层往回找，先到的路径最短
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      for (const parent of graph.byId.get(path.at(-1)!)?.requires ?? []) {
        if (seen.has(parent)) continue;
        seen.add(parent);
        const next = [...path, parent];
        queue.push(next);
        const { score, reasons } = judge(parent);
        const extra = hinted.has(parent) ? 3 : 0;
        if (extra) reasons.unshift({ kind: 'hinted' });
        if (score + extra > 0) found.push({ id: parent, path: next, score: score + extra, reasons });
      }
    }
    return found.sort((a, b) => b.score - a.score || a.path.length - b.path.length).slice(0, MAX_ROOTS);
  }

  function reviewList(): ReviewItem[] {
    const rootOf = new Map<string, string>();
    for (const id of visible) {
      if (openMistakes(id) === 0) continue;
      for (const cause of roots(id)) if (!rootOf.has(cause.id)) rootOf.set(cause.id, id);
    }
    const items: ReviewItem[] = [];
    for (const id of visible) {
      const reasons: Reason[] = [];
      let score = 0;
      const current = star(id);
      const source = rootOf.get(id);
      if (current.state === 'unlearned') {
        if (source === undefined) continue;
        reasons.push({ kind: 'unlearned' });
      } else if (current.state === 'dim') {
        score += 3 + Math.min(current.daysOver, 10) / 10;
        reasons.push({ kind: 'dim', daysOver: current.daysOver });
      } else if (current.state === 'ready') {
        score += 1.5;
        reasons.push({ kind: 'ready' });
      } else if (current.glow < FADING) {
        score += 1;
        reasons.push({ kind: 'fading', daysLeft: current.daysLeft });
      }
      const count = openMistakes(id);
      if (count > 0) {
        score += 2 * count;
        reasons.push({ kind: 'mistakes', count });
      }
      if (source !== undefined) {
        score += 1.5;
        reasons.push({ kind: 'rootOf', node: source });
      }
      if (score > 0) items.push({ id, score, reasons });
    }
    return items.sort((a, b) => b.score - a.score);
  }

  return { visible, star, openMistakes, roots, reviewList };
}
