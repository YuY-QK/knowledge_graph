import type { OwnQuestion, Question, QuizSpec } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { generateQuestions, ownProblem, ownQuestion, similarQuestion } from '../src/index.ts';
import { seeded } from './support.ts';

const count: QuizSpec = { template: 'count-objects', params: { count: [1, 30] } };
const lcm: QuizSpec = { template: 'factor-multiple', params: { ask: ['lcm'] } };
const own = (prompt: string): OwnQuestion => ({ prompt, answer: '对', wrong: ['错'] });
const mine = [own('甲'), own('乙'), own('丙')];
const isOwn = (q: Question) => ['甲', '乙', '丙'].includes(q.prompt);
const run = (request: Partial<Parameters<typeof generateQuestions>[0]>, seed = 1) =>
  generateQuestions({ quizzes: [count], count: 5, random: seeded(seed), ...request });
const ask: (...args: Parameters<typeof run>) => Question[] = (...args) => {
  const { questions, problems } = run(...args);
  expect(problems).toEqual([]);
  return questions;
};

describe('出一组题', () => {
  it('有自动题型时，固定的题最多占一半', () => {
    for (let seed = 0; seed < 50; seed++) {
      const questions = ask({ own: mine }, seed);
      expect(questions).toHaveLength(5);
      expect(questions.filter(isOwn)).toHaveLength(2);
      expect(ask({ own: mine, count: 3 }, seed).filter(isOwn)).toHaveLength(1);
    }
    expect(ask({ own: mine, ownMixed: 0 }).filter(isOwn)).toHaveLength(0);
  });

  it('自己出的题位置随机', () => {
    const places = new Set(Array.from({ length: 50 }, (_, seed) => ask({ own: mine, ownMixed: 1 }, seed).findIndex(isOwn)));
    expect(places.size).toBe(5);
  });

  it('没有自动题型时只用自己出的，不够就有几道出几道', () => {
    expect(ask({ quizzes: [], own: mine }).map((q) => q.prompt).sort()).toEqual(['丙', '乙', '甲'].sort());
    expect(ask({ quizzes: [], own: mine, count: 2 })).toHaveLength(2);
    expect(ask({ quizzes: [] })).toEqual([]);
  });

  it('不认识或参数不对的题型、写得不完整的题会跳过，并说明原因', () => {
    const bad: QuizSpec[] = [{ template: 'nothing', params: {} }, { template: 'count-objects', params: { count: [9, 1] } }];
    const { questions, problems } = run({ quizzes: bad, own: [own('甲'), { prompt: '乙', answer: '', wrong: ['2'] }] });
    expect(questions.map((q) => q.prompt)).toEqual(['甲']);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toContain('nothing');
    expect(problems[1]).toContain('看图数数');
    expect(problems[2]).toContain('乙');
  });

  it('多个题型轮流出', () => {
    for (let seed = 0; seed < 30; seed++) {
      const fromCount = ask({ quizzes: [count, lcm], count: 8 }, seed).filter((q) => q.visual);
      expect(fromCount).toHaveLength(4);
    }
  });

  it('不出重复的题', () => {
    for (let seed = 0; seed < 200; seed++) {
      const questions = ask({ quizzes: [{ template: 'count-objects', params: { count: [1, 8] } }], count: 8 }, seed);
      expect(new Set(questions.map((q) => q.visual!.count)).size).toBe(8);
    }
  });

  it('一个题型的变化用完了，先换别的题型', () => {
    const one: QuizSpec = { template: 'count-objects', params: { count: [3, 3] } };
    const questions = ask({ quizzes: [one, lcm], count: 8 });
    expect(questions.filter((q) => q.visual)).toHaveLength(1);
  });

  it('变化实在不够时允许重复，题数照出', () => {
    expect(ask({ quizzes: [{ template: 'count-objects', params: { count: [3, 3] } }], count: 8 })).toHaveLength(8);
  });

  it('同样的种子结果相同', () => {
    expect(ask({ own: mine, quizzes: [count, lcm] }, 9)).toEqual(ask({ own: mine, quizzes: [count, lcm] }, 9));
  });
});

describe('自己出的题', () => {
  it('2 到 4 个选项，一个正确', () => {
    for (const wrong of [['2'], ['2', '3', '4']]) {
      const { options } = ownQuestion({ prompt: ' 题 ', answer: ' 1 ', wrong }, seeded(1));
      expect(options).toHaveLength(wrong.length + 1);
      expect(options.filter((o) => o.correct).map((o) => o.value)).toEqual(['1']);
    }
  });

  it.each([
    [{ prompt: ' ', answer: '1', wrong: ['2'] }, '题目'],
    [{ prompt: '题', answer: '', wrong: ['2'] }, '正确答案'],
    [{ prompt: '题', answer: '长方形', wrong: [] }, '1 到 3 个'],
    [{ prompt: '题', answer: '1', wrong: ['2', '3', '4', '5'] }, '最多写 3 个'],
    [{ prompt: '[a] + 1', answer: '1', wrong: [] }, '数字范围'],
    [{ prompt: '题', answer: '1', wrong: [' '] }, '空'],
    [{ prompt: '题', answer: '{1/2}', wrong: ['{2/4}'] }, '重复'],
    [{ prompt: '题', answer: '1', wrong: ['2', '2 '] }, '重复'],
  ])('%j 说明哪里不对', (item, message) => expect(ownProblem(item)).toContain(message));

  it('自带的变数题：题里的图、分情况的答案、最简分数都用得上', () => {
    const clock = { prompt: '几时？', answer: '[h] 时', wrong: [], vars: 'h=1~12', visual: { type: 'clock', hour: 'h', minute: 0 } };
    const compare = { prompt: '[a] 和 [b]', answer: '前面大', wrong: ['一样大'], cases: [{ when: 'a<b', answer: '后面大' }], vars: 'a=1~9；b=1~9；a!=b' };
    const half = { prompt: '[a] 里取 1 份', answer: '[1/a]', wrong: [], vars: 'a=3~3', lowest: true };
    for (const question of ask({ quizzes: [], own: [clock, compare, half], count: 6 })) {
      const right = question.options.find(({ correct }) => correct)!.value;
      const [a, b] = question.prompt.split(' 和 ').map(Number);
      if (question.visual) expect(right).toBe(`${question.visual.hour} 时`);
      else expect(right).toBe(b === undefined || Number.isNaN(b) ? '{1/3}' : a! > b ? '前面大' : '后面大');
    }
  });

  it('题干要求最简分数时，没约分的写法可以作错误答案', () => {
    expect(ownProblem({ prompt: '化成最简分数', answer: '{1/2}', wrong: ['{2/4}'] })).toBeNull();
  });
});

describe('做错后换一道同类的', () => {
  it('用同一个题型，不和出过的重复', () => {
    for (let seed = 0; seed < 50; seed++) {
      const asked = ask({ quizzes: [count, lcm] }, seed);
      const wrong = asked[seed % asked.length]!;
      const similar = similarQuestion({ quizzes: [count, lcm] }, wrong, asked, seeded(seed + 1000))!;
      expect(similar.source).toEqual(wrong.source);
      const same = (q: Question) => JSON.stringify([q.prompt, q.visual, q.options.find((o) => o.correct)!.value]);
      expect(asked.map(same)).not.toContain(same(similar));
    }
  });
  it('变化用完了，宁可重复也给一道；固定的题用自动题型代替，没有就换一道没出过的，再没有就不补', () => {
    const one: QuizSpec = { template: 'count-objects', params: { count: [3, 3] } };
    const [only] = ask({ quizzes: [one], count: 1 });
    expect(similarQuestion({ quizzes: [one] }, only!, [only!], seeded(1))).toBeDefined();
    const [written] = ask({ quizzes: [], own: [own('甲')], count: 1 });
    expect(similarQuestion({ quizzes: [count] }, written!, [], seeded(1))?.source).toEqual({ quiz: 0 });
    expect(similarQuestion({ quizzes: [], own: [own('甲')] }, written!, [written!], seeded(1))).toBeUndefined();
    expect(similarQuestion({ quizzes: [], own: [own('甲'), own('乙')] }, written!, [written!], seeded(1))?.prompt).toBe('乙');
  });
});
