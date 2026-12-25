import { describe, expect, it } from 'vitest';
import { bookList, buildGraph, constellations, drawShape, SHAPES, type NodeDoc, type StarState } from '../src/index.ts';

const node = (id: string, unit?: string): NodeDoc => ({
  id, title: id, book: { grade: 1, term: 1, ...(unit && { unit }) }, requires: [], summary: '', example: '', keyPoints: [], quizzes: [],
});
const graph = buildGraph([node('a', '第1单元 数一数'), node('b', '第1单元 数一数'), node('c', '第2单元 加法'), node('own')], []);
const view = (states: Record<string, StarState>) => ({ star: (id: string): StarState => states[id] ?? { state: 'unlearned' } });
const of = (states: Record<string, StarState>) => constellations(bookList(graph, view(states))[0]!, view(states));

describe('星座', () => {
  const lit: StarState = { state: 'lit', glow: 1, daysLeft: 2 };
  it('一个单元全点亮过才连起来，变暗的也算；没写单元的不成星座', () => {
    expect(of({ a: lit, c: { state: 'ready' } }).map(({ unit, left, finished }) => [unit, left, finished])).toEqual([['第1单元 数一数', 1, false], ['第2单元 加法', 1, false]]);
    expect(of({ a: lit, b: { state: 'dim', daysOver: 3 } })[0]).toMatchObject({ left: 0, finished: true });
  });
  it('同一册里图案不重样', () => {
    const names = of({}).map(({ shape }) => shape.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('图案', () => {
  it.each(SHAPES.map((shape) => [shape.name, shape] as const))('%s：线都连得上，每个点都有线，不出格子', (_, shape) => {
    const used = new Set(shape.lines.flat());
    expect([...used].sort((a, b) => a - b)).toEqual(shape.spots.map((_, i) => i));
    expect(shape.spots.flat().every((n) => n >= 0 && n <= 100)).toBe(true);
  });
  it('星星比点少就隔开放，比点多就加位置，一颗不少', () => {
    for (const shape of SHAPES) {
      for (const count of [1, 2, 5, 10, 24]) {
        const { spots, lines } = drawShape(shape, count);
        expect(spots.flatMap(({ star }) => star ?? []).sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
        expect(lines.flat().every((i) => i < spots.length)).toBe(true);
      }
    }
  });
});
