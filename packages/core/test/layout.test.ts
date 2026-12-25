import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildGraph, labelWidth, layoutStarMap, type NodeDoc } from '../src/index.ts';

const preset = JSON.parse(readFileSync(new URL('../../content/nodes.json', import.meta.url), 'utf8')) as NodeDoc[];
const graph = buildGraph(preset, []);
const ids = graph.nodes.map((n) => n.id);

function check(g: typeof graph, visible: string[]) {
  const map = layoutStarMap(g, visible);
  expect([...map.stars.keys()].sort()).toEqual([...visible].sort());
  const boxes = visible.map((id) => {
    const { x, y } = map.stars.get(id)!;
    return { y, left: x - 26, right: x + 36 + labelWidth(g.byId.get(id)!.title) };
  });
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(map.width);
    expect(box.y).toBeGreaterThan(0);
    expect(box.y).toBeLessThan(map.height);
  }
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    if (a.y === b.y) expect(a.right <= b.left || b.right <= a.left).toBe(true);
  }));
  // 前置总在后续的下面
  for (const { from, to, points } of map.branches) {
    expect(map.stars.get(from)!.y).toBeGreaterThan(map.stars.get(to)!.y);
    expect(points[0]).toEqual(map.stars.get(from));
    expect(points.at(-1)).toEqual(map.stars.get(to));
  }
  return map;
}

describe('星图排版', () => {
  it('全部知识点：不重叠、不出界、最早学的在最下面', () => {
    const map = check(graph, ids);
    expect(map.bands.map((b) => [b.grade, b.term])).toEqual(Array.from({ length: 12 }, (_, i) => [1 + Math.floor(i / 2), 1 + (i % 2)]));
    for (let i = 1; i < map.bands.length; i++) expect(map.bands[i]!.bottom).toBe(map.bands[i - 1]!.top);
  });
  it('自带的科学知识点：一样不重叠、不出界', () => {
    const science = JSON.parse(readFileSync(new URL('../../content/science/nodes.json', import.meta.url), 'utf8')) as NodeDoc[];
    const sky = buildGraph(science, []);
    expect(sky.issues).toEqual([]);
    expect(check(sky, sky.nodes.map((n) => n.id)).bands).toHaveLength(12);
  });
  it('只显示一部分、一颗、没有', () => {
    check(graph, ids.slice(0, 7));
    check(graph, [ids[0]!]);
    expect(layoutStarMap(graph, []).stars.size).toBe(0);
  });
  it('一册里都没写前置：一行最多 6 颗，往上排', () => {
    const flat = buildGraph(Array.from({ length: 20 }, (_, i): NodeDoc => ({
      id: `n${i}`, title: `知识点${i}`, book: { grade: 1, term: 1 }, requires: [], summary: '', example: '', keyPoints: [], quizzes: [],
    })), []);
    const rows = new Map<number, number>();
    for (const { y } of check(flat, flat.nodes.map((n) => n.id)).stars.values()) rows.set(y, (rows.get(y) ?? 0) + 1);
    expect([...rows].sort(([a], [b]) => b - a).map(([, count]) => count)).toEqual([6, 6, 6, 2]);
  });
  it('200 个知识点也能很快排好', () => {
    const many: NodeDoc[] = Array.from({ length: 200 }, (_, i) => ({
      id: `n${i}`, title: `知识点${i}`, book: { grade: 1 + Math.floor(i / 34), term: i % 34 < 17 ? 1 : 2 },
      requires: i ? [`n${Math.max(0, i - 1 - (i * 7) % 9)}`, ...(i > 20 && i % 3 === 0 ? [`n${i - 15}`] : [])] : [],
      summary: '', example: '', keyPoints: [], quizzes: [],
    }));
    const big = buildGraph(many, []);
    const start = performance.now();
    check(big, big.nodes.map((n) => n.id));
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
