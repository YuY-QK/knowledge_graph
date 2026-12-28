import { describe, expect, it } from 'vitest';
import { buildGraph, relatedTo, type Link, type NodeDoc } from '../src/index.ts';

const node = (id: string, more: Partial<NodeDoc> = {}): NodeDoc => ({
  id, title: id, book: { grade: 1, term: 1 }, requires: [], summary: '', example: '', keyPoints: [], quizzes: [], ...more,
});
const link = (from: string, to: string, kind: Link['kind']): Link => ({ id: `${from}${to}`, from, to, kind, text: '' });

describe('一颗星和别的星的关系', () => {
  const graph = buildGraph(
    [
      node('a'),
      node('b', { requires: ['a'], quizzes: [{ template: 't', params: {}, mistakes: { x: { confusedWith: 'z' } } }] }),
      node('c', { requires: ['b'] }),
      node('d'),
      node('e'),
      node('g'),
      node('z'),
      node('h', { requires: ['a'] }),
    ],
    [{ id: 'h', fields: {}, hidden: true }],
  );
  const none = { kin: [], again: [] };
  const map = { kin: [{ from: 'e', to: 'b' }, { from: 'a', to: 'b' }], again: [{ from: 'g', to: 'b' }] };

  it('分成五种，每颗只算最要紧的一种', () => {
    expect([...relatedTo(graph, map, [link('d', 'b', 'uses'), link('b', 'z', 'similar'), link('b', 'c', 'uses')], 'b')]).toEqual([
      ['a', 'before'],
      ['c', 'after'],
      ['g', 'again'],
      ['z', 'mixed'],
      ['d', 'linked'],
      ['e', 'linked'],
    ]);
  });
  it('弄混是互相的；家长连成“很像”的也算容易弄混', () => {
    expect([...relatedTo(graph, map, [], 'z')]).toEqual([['b', 'mixed']]);
    expect([...relatedTo(graph, none, [link('d', 'e', 'similar')], 'e')]).toEqual([['d', 'mixed']]);
  });
  it('藏起来的不算；没有的知识点没有关系', () => {
    expect([...relatedTo(graph, none, [], 'a').keys()]).toEqual(['b']);
    expect(relatedTo(graph, map, [], 'h').size).toBe(0);
    expect(relatedTo(graph, map, [], '没有').size).toBe(0);
  });
});
