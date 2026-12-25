import { buildGraph, type GraphNode } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { createQuiz, createReview, createSimilar, partsOf, quizSize, type Asked } from '../src/usecases/family/quiz.ts';
import { PRESET } from '../src/usecases/family/store.ts';

const graph = buildGraph(PRESET, []);
const node = (id: string): GraphNode => graph.byId.get(id)!;

describe('自带的题每次换数', () => {
  it('孩子每次做的不是同样的几道，做错了有同类的补', () => {
    const lonely = node('p012');
    expect(lonely.quizzes).toEqual([]);
    const rounds = Array.from({ length: 10 }, () => createQuiz(lonely, 3));
    expect(rounds.flatMap(({ problems }) => problems)).toEqual([]);
    const prompts = new Set(rounds.flatMap(({ questions }) => questions.map(({ prompt }) => prompt)));
    expect(prompts.size).toBeGreaterThan(10);
    const [first] = rounds[0]!.questions;
    expect(createSimilar(lonely, first!, rounds[0]!.questions)!.source).toEqual(first!.source);
  });

  it('做几道：能换数的照设的数，都固定的有几道做几道', () => {
    expect(quizSize(node('p012'), 5)).toBe(5);
    const fixed = node('p014');
    expect(quizSize({ ...fixed, given: fixed.given.slice(0, 3) }, 5)).toBe(3);
    expect(quizSize(fixed, 5)).toBe(5);
  });

  it('每个知识点都出得了题，没有用不了的', () => {
    expect(graph.nodes.flatMap((one) => createQuiz(one, 1).problems)).toEqual([]);
  });
});

describe('混合复习', () => {
  it('最多五个知识点，每个两道，同一个知识点的不挨着；题目有问题的跳过', () => {
    const pool = ['p012', 'p014', 'add10', 'add9', 'p019', 'add876'].map(node);
    const asks = createReview([{ ...pool[0]!, id: 'bad', quizzes: [{ template: '没有这个', params: {} }] }, ...pool]);
    const nodes = asks.map((ask) => ask.node);
    expect(nodes).toEqual([...pool.slice(0, 5), ...pool.slice(0, 5)].map(({ id }) => id));
  });

  it('按知识点分开算；还没答到的不算做完', () => {
    const asks = ['a', 'b', 'a', 'b'].map((id) => ({ node: id }) as Asked);
    expect(partsOf(asks, ['right', 'wrong', 'fixed'], [{ node: 'b', text: 'x', cause: 'slip' }, { node: 'a', text: 'y', fixed: true }])).toEqual([
      { node: 'a', total: 2, right: 2, wrong: [{ text: 'y', fixed: true }], done: true },
      { node: 'b', total: 2, right: 0, wrong: [{ text: 'x', cause: 'slip' }], done: false },
    ]);
  });
});
