import { describe, expect, it } from 'vitest';
import { ancestors, buildGraph, readFamily, requireProblem, settle, withVaried, type NodeDoc } from '../src/index.ts';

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

describe('以前自己加的，就是自带的那个知识点', () => {
  const given = [{ id: 'q1', prompt: '1 + 1 = ？', answer: '2', wrong: [], fill: true }, { id: 'q2', prompt: '1 + 2 = ？', answer: '3', wrong: [], fill: true }];
  const preset: NodeDoc[] = [
    { ...node('one'), title: '数一数', example: '自带的例子', exampleFigure: 'f', keyPoints: ['自带'], given },
    { ...node('two', ['one']), title: '加法', book: { grade: 1, term: 1, unit: '第1单元' }, lab: 'add/lab' },
  ];
  const mine = (id: string, title: string, more = {}) => ({ id, fields: { title, book: { grade: 1, term: 1 } as const, summary: '', example: '', keyPoints: [], requires: [], quizzes: [], ...more } });

  it('名字和册都一样就合成一个：编号用原来的，空着的用自带的，写了的用自己的', () => {
    const graph = buildGraph(preset, [mine('x', '数一数', { summary: '我写的' }), mine('y', '加法', { requires: ['x'], lab: 'add' })]);
    expect(graph.nodes.map(({ id }) => id)).toEqual(['x', 'y']);
    expect(graph.byId.get('x')).toMatchObject({ summary: '我写的', example: '自带的例子', exampleFigure: 'f', keyPoints: ['自带'], custom: false, twinOf: 'one', given });
    expect(graph.byId.get('y')).toMatchObject({ requires: ['x'], lab: 'add/lab', book: { unit: '第1单元' } });
  });
  it('记在自带编号上的学习记录和题目，跟着算到合成后的编号上', () => {
    const own = { id: 'q', node: 'one', prompt: '？', answer: '1', wrong: [], order: 0 };
    const graph = buildGraph(preset, [mine('x', '数一数')], [own]);
    expect(graph.byId.get('x')!.questions).toEqual([own]);
    const family = { ...readFamily([]), notes: [{ id: 'n', node: 'one', text: '', at: 0 }, { id: 'm', node: 'two', text: '', at: 0 }] };
    expect(settle(family, graph).notes.map((note) => note.node)).toEqual(['x', 'two']);
    expect(settle(family, buildGraph(preset, []))).toBe(family);
  });
  it('没自己加的，前置也指到合成后的编号', () => {
    expect(buildGraph(preset, [mine('x', '数一数')]).byId.get('two')!.requires).toEqual(['x']);
  });
  it('另一册的同名知识点不合并；两台设备各加了一个，只认一个，别的还在', () => {
    expect(buildGraph(preset, [{ id: 'x', fields: { title: '数一数', book: { grade: 2, term: 1 } } }]).nodes).toHaveLength(3);
    const twice = [mine('x', '数一数'), mine('w', '数一数')];
    expect(buildGraph(preset, twice)).toEqual(buildGraph(preset, [...twice].reverse()));
    expect(buildGraph(preset, twice).nodes).toHaveLength(3);
  });
  it('记了 of 的改了名字也认得出，空着的就是不要', () => {
    const patch = { ...mine('x', '新名字'), of: 'one' };
    const graph = buildGraph(preset, [patch]);
    expect(graph.nodes.map(({ title }) => title)).toEqual(['新名字', '加法']);
    expect(graph.byId.get('x')).toMatchObject({ example: '', keyPoints: [], given });
    expect(graph.byId.get('x')!.exampleFigure).toBeUndefined();
  });
  it('自带的题：不用的、自己写过一样的不出现', () => {
    const own = { id: 'q', node: 'one', prompt: '1 + 2 = ？', answer: '3', wrong: [], order: 0 };
    expect(buildGraph(preset, [], [own]).byId.get('one')!.given.map(({ id }) => id)).toEqual(['q1']);
    expect(buildGraph(preset, [{ id: 'one', fields: { dropped: ['q1'] } }]).byId.get('one')!.given.map(({ id }) => id)).toEqual(['q2']);
  });
  it('自带的题能换数的换成变数的写法：编号不变；要留着原题的另外加一道', () => {
    const list = [{ id: 'q1', prompt: '1 + 2 = ？', answer: '3', wrong: [], fill: true }, { id: 'q2', prompt: '图里有几个？', answer: '4', wrong: [], figure: 'f' }, { id: 'q3', prompt: '哪个是圆？', answer: '球', wrong: [] }];
    const changing = { answer: '[a]', wrong: [], vars: 'a=1~9' };
    expect(withVaried(list, { q1: { ...changing, prompt: '1 + [a-1] = ？' }, q2: { ...changing, prompt: '一排 [a] 个', extra: true } })).toEqual([
      { ...changing, id: 'q1', prompt: '1 + [a-1] = ？', was: { prompt: '1 + 2 = ？', answer: '3' } },
      list[1], { ...changing, id: 'q2v', prompt: '一排 [a] 个' }, list[2],
    ]);
  });
  it('自带的知识点后来去掉了，对它的改动不会变成一个没名字的知识点', () => {
    expect(buildGraph(preset, [{ id: 'gone', fields: { summary: '改过' } }]).nodes).toHaveLength(2);
  });
});
