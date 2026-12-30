import { buildGraph, type GraphNode } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { createQuiz, createReview, createSimilar, describeWrong, missedWords, partsOf, quizSize, type Asked } from '../src/usecases/family/quiz.ts';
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

describe('语文', () => {
  it('错过的字和诗句，下次先考', () => {
    const wrong = (id: string, text: string) => [{ id: 'm', kid: 'k', node: id, text, at: 1, source: 'quiz', cause: null, fixedAt: null, asked: null }] as unknown as Parameters<typeof missedWords>[0];
    const chars = node('chi-5a-u4-l11-zi');
    expect(missedWords(wrong(chars.id, '看拼音，把缺的字写出来：悲（āi）　填了 没想起来怎么写，正确答案是 哀'), 'k', chars, 2)).toEqual(['哀']);
    const poem = node('chi-5a-u4-shi-er');
    expect(missedWords(wrong(poem.id, '“死去元知万事空”的下一句是什么？　填了 不见，正确答案是 但悲不见九州同。'), 'k', poem, 2)).toEqual(['但悲不见九州同。']);
    expect(quizSize(chars, 3)).toBe(6);
    expect(quizSize(poem, 5)).toBe(5);
    const words = node('chi-5a-u1-ci');
    expect(missedWords(wrong(words.id, '“欣赏”的近义词是哪个？　填了 讨厌，正确答案是 观赏'), 'k', words, 2)).toEqual(['欣赏']);
  });
});

describe('英语', () => {
  const friends = node('eng-5a-u1-friends');
  it('单词一次至少考 6 个，句子照设的数', () => {
    expect([quizSize(friends, 3), quizSize(friends, 8), quizSize(node('eng-5a-u1-like'), 3)]).toEqual([6, 8, 3]);
  });

  it('错过的单词从错题里认出来：这个孩子的、最近的，没订正的不管多久', () => {
    const now = 100 * 86_400_000;
    const text = describeWrong({ prompt: '拼出这个单词：聪明的', letters: '______', options: [{ value: 'clever', correct: true }] }, { value: 'clevar', correct: false }).text;
    const one = (extra: object) => ({ id: 'm', kid: 'a', node: friends.id, text, asked: null, cause: null, source: 'quiz', at: now, fixedAt: null, ...extra }) as never;
    expect(missedWords([one({})], 'a', friends, now)).toEqual(['clever']);
    expect(missedWords([one({ kid: 'b' })], 'a', friends, now)).toEqual([]);
    expect(missedWords([one({ at: 0 })], 'a', friends, now)).toEqual(['clever']);
    expect(missedWords([one({ at: 0, fixedAt: 1 })], 'a', friends, now)).toEqual([]);
  });
});
