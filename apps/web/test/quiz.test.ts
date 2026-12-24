import { buildGraph, type GraphNode } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { createQuiz, createSimilar, quizSize } from '../src/usecases/family/quiz.ts';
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
