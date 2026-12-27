import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildGraph, foldLabel, layoutRadial, relatedTo, sortThemes, subjectGraph, type Link, type NodeDoc, type ThemeArea } from '../src/index.ts';

const json = (name: string) => JSON.parse(readFileSync(new URL(`../../content/${name}.json`, import.meta.url), 'utf8'));
const preset = [...json('nodes'), ...json('science/nodes'), ...json('english/nodes')] as NodeDoc[];
const areas = json('themes') as Record<'math' | 'science' | 'english', ThemeArea[]>;

const node = (id: string, title: string, more: Partial<NodeDoc> = {}): NodeDoc => ({
  id, title, book: { grade: 1, term: 1 }, requires: [], summary: '', example: '', keyPoints: [], quizzes: [], ...more,
});
const words: ThemeArea[] = [{ area: '数', themes: [{ name: '分数', words: ['分数'] }, { name: '百分数', words: ['百分数'] }, { name: '乘法', words: ['乘'] }] }];
const link = (from: string, to: string, kind: Link['kind']): Link => ({ id: `${from}${to}`, from, to, kind, text: '' });

describe('主题', () => {
  const graph = buildGraph(
    [node('a', '分数的意义'), node('b', '百分数的意义'), node('c', '分数乘整数'), node('d', '百分数和分数互化'), node('e', '拼一拼', { book: { grade: 1, term: 1, unit: '分数' } })],
    [{ id: 'mine', fields: { title: '繁分数', book: { grade: 1, term: 2 } } }],
  );
  const themes = sortThemes(graph, words);
  const names = (id: string) => themes.of(id).map(({ name }) => name);

  it('先认长的词：百分数里的“分数”不算分数', () => {
    expect(names('b')).toEqual(['百分数']);
    expect(names('d').sort()).toEqual(['分数', '百分数']);
  });
  it('名字看不出来的看单元；家长自己加的也归进去', () => {
    expect(names('e')).toEqual(['分数']);
    expect(names('mine')).toEqual(['分数']);
  });
  it('知识点少的主题说得更准，排在前面', () => expect(names('c')).toEqual(['乘法', '分数']));

  it.each(['math', 'science', 'english'] as const)('%s 自带的知识点都有主题，词表里没有空的主题', (subject) => {
    const ours = subjectGraph(buildGraph(preset, []), subject);
    const sorted = sortThemes(ours, areas[subject]);
    expect(ours.nodes.filter(({ id }) => sorted.of(id).length === 0).map(({ title }) => title)).toEqual([]);
    expect(sorted.all).toHaveLength(areas[subject].flatMap(({ themes }) => themes).length);
  });
});

describe('联想', () => {
  const unit = { grade: 1, term: 1, unit: '第1单元' } as const;
  const graph = buildGraph(
    [
      node('a', '分数一', { book: unit }),
      node('b', '分数二', { book: unit, requires: ['a'], quizzes: [{ template: 't', params: {}, mistakes: { x: { confusedWith: 'z' } } }] }),
      node('c', '分数三', { requires: ['b'] }),
      node('d', '画画', { book: unit }),
      node('z', '跳绳'),
      node('h', '分数四'),
      ...Array.from({ length: 9 }, (_, i) => node(`n${i}`, `分数题${i}`)),
    ],
    [{ id: 'h', fields: {}, hidden: true }],
  );
  const themes = sortThemes(graph, words);

  it('分好组，每个只出现一次，藏起来的不算，没列完的写明还有几个', () => {
    const groups = relatedTo(graph, themes, [link('d', 'b', 'uses'), link('b', 'z', 'similar')], 'b');
    expect(groups.map(({ kind, theme, nodes, more }) => [kind, theme, nodes.length, more])).toEqual([
      ['mixed', undefined, 1, 0],
      ['linked', undefined, 1, 0],
      ['before', undefined, 1, 0],
      ['after', undefined, 1, 0],
      ['theme', '分数', 6, 3],
    ]);
    const all = groups.flatMap(({ nodes }) => nodes);
    expect(new Set(all).size).toBe(all.length);
    expect(all).not.toContain('h');
  });
  it('弄混是互相的；只剩同一单元的也列出来', () => {
    expect(relatedTo(graph, themes, [], 'z')).toEqual([{ kind: 'mixed', nodes: ['b'], more: 0 }]);
    expect(relatedTo(graph, themes, [], 'd')).toEqual([{ kind: 'unit', nodes: ['a', 'b'], more: 0 }]);
  });
  it('藏起来的、没有的知识点没有联想', () => {
    expect(relatedTo(graph, themes, [], 'h')).toEqual([]);
    expect(relatedTo(graph, themes, [], '没有')).toEqual([]);
  });

  it.each(['math', 'science', 'english'] as const)('%s 自带的每个知识点都有能联想的，数量看得过来', (subject) => {
    const ours = subjectGraph(buildGraph(preset, []), subject);
    const sorted = sortThemes(ours, areas[subject]);
    for (const { id, title } of ours.nodes) {
      const count = relatedTo(ours, sorted, [], id).reduce((sum, { nodes }) => sum + nodes.length, 0);
      expect(count, title).toBeGreaterThanOrEqual(3);
      expect(count, title).toBeLessThanOrEqual(36);
    }
  });
});

describe('联想图的摆法', () => {
  const leaves = (count: number, name: string) => Array.from({ length: count }, (_, i) => ({ id: `${name}${i}`, title: '小数点移动引起的大小变化' }));
  const { groups, width, height } = layoutRadial([{ leaves: leaves(3, 'a'), side: 'left' }, { leaves: leaves(9, 'b'), side: 'right' }, { leaves: leaves(6, 'c') }, { leaves: leaves(1, 'd') }]);
  const all = groups.flatMap((group) => group.leaves);

  it('固定的那边不变，其余放到少的那边', () => expect(groups.map(({ left }) => left)).toEqual([true, false, true, false]));
  it('同一边的上下隔开，能点准，都在画面里', () => {
    for (const side of [true, false]) {
      const ys = all.filter(({ left }) => left === side).map(({ y }) => y).sort((a, b) => a - b);
      ys.slice(1).forEach((y, i) => expect(y - ys[i]!).toBeGreaterThanOrEqual(44));
    }
    for (const { x, y } of all) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(width);
      expect(y).toBeGreaterThan(20);
      expect(y).toBeLessThan(height - 20);
    }
  });
  it('长名字折成两行，不拆开数字，标点不放在行首', () => {
    expect(foldLabel('分数的意义')).toEqual(['分数的意义']);
    expect(foldLabel('已知一个数的百分之几求这个数')).toEqual(['已知一个数的', '百分之几求这个数']);
    expect(foldLabel('两位数减一位数、整十数')).toEqual(['两位数减一位数、', '整十数']);
    expect(foldLabel('10000以内数的认识和加减').map((line) => line.length)).toEqual([9, 5]);
  });
  it('一组都没有也画得出中间那颗', () => expect(layoutRadial([]).width).toBeGreaterThan(0));
});
