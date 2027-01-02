import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bookOrder, buildGraph, createKidView, type NodeDoc, type NodePatch, type Pace, type Progress } from '../src/index.ts';

// 原型导出的对照数据，见 scripts/golden-from-prototype.mjs
interface ProtoNode { t: string; gr: number; sem: 1 | 2; p: string[]; off: boolean }
interface Case {
  input: {
    grade: number;
    pace: Pace;
    nodes: Record<string, ProtoNode>;
    progress: Record<string, { learned: boolean; level: number; last: number }>;
    mistakes: { node: string; done: boolean; root: string | null }[];
  };
  order: string[];
  requires: Record<string, string[]>;
  visible: string[];
  stars: Record<string, [string, number | null, number]>;
  roots: Record<string, [string, number, string[]][]>;
  review: [string, number, number][];
}
const data = JSON.parse(readFileSync(new URL('./fixtures/prototype.json', import.meta.url), 'utf8')) as {
  now: number;
  core: { id: string; t: string; g: string; p: string[] }[];
  cases: Case[];
};
const doc = (id: string, title: string, grade: number, term: 1 | 2, requires: string[]): NodeDoc => ({
  id, title, book: { grade, term }, requires, summary: '', example: '', keyPoints: [], quizzes: [],
});
const preset = data.core.map((n) => doc(n.id, n.t, '一二三四五六'.indexOf(n.g[0]!) + 1, n.g[1] === '下' ? 2 : 1, n.p));
const STATE: Record<string, string> = { unlearned: 'fog', ready: 'new', lit: 'lit', dim: 'dim' };

describe('和原型算出来的一样', () => {
  it.each(data.cases.map((c, i) => [i, c] as const))('第 %i 组', (_, c) => {
    const patches: NodePatch[] = Object.entries(c.input.nodes).map(([id, n]) => ({
      id, fields: { title: n.t, book: { grade: n.gr, term: n.sem }, requires: n.p }, hidden: n.off,
    }));
    const graph = buildGraph(preset, patches);
    expect(graph.nodes.map((n) => n.id)).toEqual(c.order);
    expect(Object.fromEntries([...graph.byId.values()].map((n) => [n.id, n.requires]))).toEqual(c.requires);
    // 原型里 learned 为假但有等级的，一样当作没学
    const progress = new Map<string, Progress>(Object.entries(c.input.progress).map(([id, p]) => [id, { ...p, lastDay: '' }]));
    // 正式版一天只轮到几颗，原型是到时间的全变暗：放开来比
    const view = createKidView({
      graph, grade: c.input.grade, progress, pace: c.input.pace, now: data.now, daily: Infinity,
      mistakes: c.input.mistakes.filter((m) => !m.done).map((m) => ({ node: m.node, ...(m.root && { root: m.root }) })),
    });
    expect(view.visible).toEqual(c.visible);
    for (const id of c.visible) {
      const star = view.star(id);
      const days = star.state === 'lit' ? star.daysLeft : star.state === 'dim' ? star.daysOver : null;
      expect([STATE[star.state], days, view.openMistakes(id)]).toEqual(c.stars[id]);
      expect(view.roots(id).map((r) => [r.id, r.score, r.path])).toEqual(c.roots[id]);
    }
    // 分数和原型一样；同分的，原型按图谱先后，现在改成后学的那一册在前
    const book = (id: string) => bookOrder(graph.byId.get(id)!.book);
    const review = [...c.review].sort(([a, x], [b, y]) => (x === y ? book(b) - book(a) : y - x));
    expect(view.reviewList().map((r) => [r.id, Math.round(r.score * 1e6) / 1e6, r.reasons.length])).toEqual(review);
  });
});
