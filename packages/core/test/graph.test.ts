import { describe, expect, it } from 'vitest';
import { ancestors, buildGraph, requireProblem, type NodeDoc } from '../src/index.ts';

const node = (id: string, requires: string[] = [], grade = 1): NodeDoc => ({
  id, title: id, book: { grade, term: 1 }, requires, summary: '原文', example: '', keyPoints: [], quizzes: [],
});

describe('图谱', () => {
  it('家长只改一个字段，其余跟着预置更新', () => {
    const patches = [{ id: 'a', fields: { title: '改过的' } }];
    const updated = { ...node('a'), summary: '新原文' };
    expect(buildGraph([updated], patches).nodes[0]).toMatchObject({ title: '改过的', summary: '新原文', changed: true, custom: false });
  });
  it('两台设备各加一条凑成圈：断开的一样，和改动先后无关', () => {
    const preset = [node('a'), node('b'), node('c')];
    const patches = [
      { id: 'a', fields: { requires: ['b'] } },
      { id: 'b', fields: { requires: ['a'] } },
      { id: 'z', fields: { title: 'z' } },
      { id: 'y', fields: { title: 'y' } },
    ];
    const one = buildGraph(preset, patches);
    const two = buildGraph(preset, [...patches].reverse());
    expect(two).toEqual(one);
    expect(one.issues).toEqual([{ kind: 'cycle', node: 'b', requires: 'a' }]);
  });
  it('缺少的和更晚学的前置不采用，但说得出是哪条', () => {
    const graph = buildGraph([node('a', ['gone', 'late']), node('late', [], 3)], []);
    expect(graph.byId.get('a')!.requires).toEqual([]);
    expect(graph.issues.map((i) => i.kind).sort()).toEqual(['later', 'missing']);
  });
  it('不改动传进来的资料', () => {
    const preset = [node('a', ['b']), node('b', ['a'])];
    const copy = structuredClone(preset);
    buildGraph(preset, []);
    expect(preset).toEqual(copy);
  });
  it('检查能不能设成前置', () => {
    const graph = buildGraph([node('a'), node('b', ['a']), node('c', ['b']), node('late', [], 3)], []);
    expect([...ancestors(graph, 'c')].sort()).toEqual(['a', 'b']);
    const book = { grade: 1, term: 1 } as const;
    expect(requireProblem(graph, { id: 'a', book }, 'c')).toBe('cycle');
    expect(requireProblem(graph, { id: 'a', book }, 'a')).toBe('cycle');
    expect(requireProblem(graph, { id: 'a', book }, 'late')).toBe('later');
    expect(requireProblem(graph, { id: 'c', book }, 'a')).toBe(null);
  });
});
