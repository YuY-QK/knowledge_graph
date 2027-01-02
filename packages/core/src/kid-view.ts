import { bookOrder, type Graph } from './graph.ts';
import { FADING, overdue, PACE_DAILY, starState, type Pace, type Progress, type StarState } from './progress.ts';

export interface OpenMistake {
  node: string;
  /** 做错的题指向的更早的知识点 */
  root?: string;
  /** 算错了、看错题：会做，不说明没弄懂 */
  careless?: boolean;
}

export interface KidViewInput {
  graph: Graph;
  grade: number;
  progress: ReadonlyMap<string, Progress>;
  /** 这个孩子还没订正的错题 */
  mistakes: readonly OpenMistake[];
  pace: Pace;
  now: number;
  /**
   * 今天一早的样子，和今天什么时候结束。今天复习哪几颗照它定，一整天不变：
   * 做完一颗不会又冒出一颗，做错、订正了也不会换。不写就按现在的算
   */
  morning?: { progress: ReadonlyMap<string, Progress>; mistakes: readonly OpenMistake[]; end: number };
  /** 一天最多复习几颗，不写按 pace */
  daily?: number;
  /** 有没有题可做。没有题的不排，免得一直占着位置 */
  usable?: (id: string) => boolean;
}

export type Reason =
  | { kind: 'unlearned' }
  | { kind: 'ready' }
  | { kind: 'dim'; daysOver: number }
  | { kind: 'fading'; daysLeft: number }
  /** careless 是其中算错、看错的 */
  | { kind: 'mistakes'; count: number; careless: number }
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
  /** 和这个孩子现在有关的知识点，按图谱顺序：复习、错题、统计只看这些。星图上画的是全部 */
  visible: string[];
  /** 今天该复习、还没复习的，最该先做的在前。只有它们是 dim，别的到时间了也先亮着排队 */
  today: string[];
  /** 一天最多复习几颗 */
  daily: number;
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

/** 一个孩子眼里的星图：状态、可见范围、根源和待复习清单，规则见 PRD 第 6 节 */
export function createKidView(input: KidViewInput): KidView {
  const { graph, grade, progress, mistakes, pace, now, morning, daily = PACE_DAILY[pace], usable = () => true } = input;
  const shown = (id: string) => graph.byId.get(id)?.hidden === false;
  const open = mistakes.filter((mistake) => shown(mistake.node));
  const counts = new Map<string, number>();
  const slips = new Map<string, number>();
  for (const { node, careless } of open) {
    counts.set(node, (counts.get(node) ?? 0) + 1);
    if (careless) slips.set(node, (slips.get(node) ?? 0) + 1);
  }

  /** 只看时间，不管今天轮没轮到；找根源用它 */
  const plain = (id: string) => starState(progress.get(id), pace, now);
  const openMistakes = (id: string) => counts.get(id) ?? 0;
  const carelessOf = (id: string) => slips.get(id) ?? 0;
  /** 真没弄懂的错题；找根源只看这些 */
  const lostOf = (id: string) => openMistakes(id) - carelessOf(id);
  const visible = visibleNodes();
  const rootOf = rootsOfMistakes();
  // 今天做过、用到过、家长改过的，就不用再复习了
  const today = morning
    ? createKidView({ graph, grade, pace, daily, usable, progress: morning.progress, mistakes: morning.mistakes, now: morning.end }).today
        .filter((id) => progress.get(id)?.last === morning.progress.get(id)!.last)
    : pickDue();
  const due = new Set(today);

  function star(id: string): StarState {
    const current = plain(id);
    if (due.has(id)) return current.state === 'dim' ? current : { state: 'dim', daysOver: 0 };
    return current.state === 'dim' ? { state: 'lit', glow: 0, daysLeft: 0, queued: true } : current;
  }

  /**
   * 到时间的里面先复习哪几颗：错题找到的根源先来，再是忘得最多的。
   * 家长标记、摸底点亮的，孩子自己没做过，有空位才抽查一颗，后学的先来。
   */
  function pickDue(): string[] {
    const waiting = visible.filter((id) => plain(id).state === 'dim' && usable(id));
    const book = (id: string) => bookOrder(graph.byId.get(id)!.book);
    const late = (id: string) => overdue(progress.get(id)!, pace, now);
    const check = (id: string) => progress.get(id)!.marked === true && !rootOf.has(id);
    const own = waiting.filter((id) => !check(id)).sort((a, b) => Number(rootOf.has(b)) - Number(rootOf.has(a)) || late(b) - late(a) || book(b) - book(a));
    const marked = waiting.filter(check).sort((a, b) => book(b) - book(a));
    return [...own.slice(0, daily), ...(own.length < daily ? marked.slice(0, 1) : [])];
  }

  /** 真没弄懂的错题，根源可能在哪 */
  function rootsOfMistakes(): Map<string, string> {
    const found = new Map<string, string>();
    for (const id of visible) {
      if (lostOf(id) === 0) continue;
      for (const cause of roots(id)) if (!found.has(cause.id)) found.set(cause.id, id);
    }
    return found;
  }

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
    // 本年级学完紧接着的下一步
    for (const node of graph.nodes) if (node.requires.some((id) => current.has(id))) found.add(node.id);
    return graph.nodes.filter((node) => found.has(node.id)).map((node) => node.id);
  }

  function judge(id: string): { score: number; reasons: Reason[] } {
    const reasons: Reason[] = [];
    let score = 0;
    const current = plain(id);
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
    const count = lostOf(id);
    if (count > 0) {
      score += 2 * count;
      reasons.push({ kind: 'mistakes', count, careless: 0 });
    }
    return { score, reasons };
  }

  function roots(id: string): RootCause[] {
    const hinted = new Set(open.filter((m) => m.node === id && m.root !== undefined && !m.careless).map((m) => m.root));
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
      }
      const count = openMistakes(id);
      if (count > 0) {
        score += 2 * lostOf(id) + carelessOf(id);
        reasons.push({ kind: 'mistakes', count, careless: carelessOf(id) });
      }
      if (source !== undefined) {
        score += 1.5;
        reasons.push({ kind: 'rootOf', node: source });
      }
      if (score > 0) items.push({ id, score, reasons });
    }
    // 一样急的，先复习后学的那一册：用得上前面的，也更接近现在的课
    const book = ({ id }: ReviewItem) => bookOrder(graph.byId.get(id)!.book);
    return items.sort((a, b) => b.score - a.score || book(b) - book(a));
  }

  return { visible, today, daily, star, openMistakes, roots, reviewList };
}
