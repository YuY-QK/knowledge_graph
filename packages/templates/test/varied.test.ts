import type { OwnQuestion } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { generateQuestions, ownProblem, ownQuestion, plainFractions, similarQuestion, tidyFractions } from '../src/index.ts';
import { seeded } from './support.ts';

const own = (prompt: string, answer: string, vars = '', wrong: string[] = []): OwnQuestion => ({ prompt, answer, wrong, vars });
/** 出很多道，返回每道的题目、答案和错误答案 */
const many = (item: OwnQuestion, count = 60) => {
  expect(ownProblem(item)).toBeNull();
  return Array.from({ length: count }, (_, seed) => {
    const [question] = generateQuestions({ quizzes: [], own: [item], count: 1, random: seeded(seed) }).questions;
    const right = question!.options.filter((option) => option.correct);
    expect(right).toHaveLength(1);
    return { prompt: question!.prompt, right: right[0]!.value, options: question!.options };
  });
};
const numbers = (text: string) => [...text.matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));

describe('变数题', () => {
  it('每次换数，答案跟着算，一个正确三个错误且不重复', () => {
    const asked = many(own('[a] + [b] = ？', '[a+b]', 'a=2~9；b=2~9；a+b>10'));
    for (const { prompt, right, options } of asked) {
      const [a, b] = numbers(prompt) as [number, number];
      expect(a + b).toBe(Number(right));
      expect(a + b).toBeGreaterThan(10);
      expect(new Set(options.map((option) => option.value)).size).toBe(4);
    }
    expect(new Set(asked.map((one) => one.prompt)).size).toBeGreaterThan(10);
  });

  it('减法不会出负数，除法只出除得尽的', () => {
    for (const { prompt, right } of many(own('[a] − [b]', '[a-b]', 'a=1~9, b=1~9'))) {
      const [a, b] = numbers(prompt) as [number, number];
      expect(Number(right)).toBe(a - b);
      expect(a).toBeGreaterThanOrEqual(b);
    }
    for (const { prompt, right } of many(own('[a] ÷ [b]', '[a÷b]', 'a=10~99 、b=2~9；a÷b<10；a是b的倍数'))) {
      const [a, b] = numbers(prompt) as [number, number];
      expect(b * Number(right)).toBe(a);
    }
  });

  it('全角符号、中文写法、大写字母、省略乘号都认；小数没有误差', () => {
    for (const { prompt, right } of many(own('每支 【Ａ】 元，买 [b] 支再加 1 元', '【2a＋（b－1）×a－a】元', 'A＝0.1～0.9；b：3到5'), 30)) {
      const [a, b] = numbers(prompt) as [number, number];
      expect(right).toBe(`${Number((a * b).toFixed(1))}元`);
    }
  });

  it('余数、最大公因数这些函数', () => {
    for (const { prompt, right } of many(own('[a] ÷ [b] = ？', '[商(a,b)]……[余(a,b)]', 'a=10~50；b=3~9；余(a,b)>0'), 30)) {
      const [a, b] = numbers(prompt) as [number, number];
      expect(right).toBe(`${Math.floor(a / b)}……${a % b}`);
    }
    expect(many(own('[a] 和 [b]', '[最大公因数(a,b)]', 'a=12；b=18'), 1)[0]!.right).toBe('6');
  });

  it('自己写的错误答案也跟着变，和正确答案一样时换掉', () => {
    for (const { prompt, options } of many(own('[a] × [b]', '[a*b]', 'a=2~5；b=2~5', ['[a+b]']))) {
      const [a, b] = numbers(prompt) as [number, number];
      const wrong = options.filter((option) => !option.correct).map((option) => option.value);
      expect(wrong).toHaveLength(3);
      if (a + b !== a * b) expect(wrong).toContain(String(a + b));
    }
  });

  it('方括号外的字照原样写，可以考列式', () => {
    const [one] = many(own('每本 [a] 元，买 [b] 本，怎么列式？', '[a] × [b]', 'a=5；b=3', ['[a] + [b]']), 1);
    expect(one!.right).toBe('5 × 3');
  });

  it('组合很多时也能出，而且不只出那几道', () => {
    const asked = many(own('[a] + [b] + [c]', '[a+b+c]', 'a=100~999；b=100~999；c=100~999'), 40);
    expect(new Set(asked.map((one) => one.prompt)).size).toBe(40);
  });

  it.each([
    ['[a] + 1', '[a+1]', 'a=9~2', '不大于'],
    ['[a] + [b]', '[a+b]', 'a=2~9', '没有写 b 的范围'],
    ['[a] + 1', 'a+1', 'a=2~9', '方括号'],
    ['[a] + 1', '[a+]', 'a=2~9', '看不懂'],
    ['[a] + 1', '[a+1]', 'a 从 2 开始', '看不懂'],
    ['9 + 1', '10', 'a=2~9', '用上'],
    ['[a] − [b]', '[a-b]', 'a=1~3；b=5~9', '出不了'],
    ['[a] 是', '形状', 'a=1~3', '错误答案'],
  ])('%s｜%s｜%s：说明哪里不对', (prompt, answer, vars, message) => expect(ownProblem(own(prompt, answer, vars))).toContain(message));

  it('表格里写的题没有勾选框，出不了时让人换范围，不提勾选', () => {
    const own = (answer: string, vars: string) => ownProblem({ prompt: '[a]和[b]', answer, wrong: [], vars });
    expect(own('[a-b]', 'a=1~3；b=5~9')).toBe('这些范围里一道题也出不了：得数是负数，请换个范围，或者改成做一个模板');
    expect(own('[a÷b]', 'a=1；b=3')).toContain('得数除不尽，请换个范围');
  });

  it('一组题里不重复；做错了补的是同一道题换数', () => {
    const item = own('[a] + [b]', '[a+b]', 'a=2~9；b=2~9');
    const other = own('[a] × [b]', '[a*b]', 'a=2~9；b=2~9');
    const { questions } = generateQuestions({ quizzes: [], own: [item, other], count: 8, random: seeded(3) });
    expect(new Set(questions.map((question) => question.prompt)).size).toBe(8);
    for (const question of questions) {
      const similar = similarQuestion({ quizzes: [], own: [item, other] }, question, questions, seeded(4))!;
      expect(similar.source).toEqual(question.source);
      expect(similar.prompt).not.toBe(question.prompt);
    }
  });
});

describe('自动配错误答案', () => {
  it.each(['14', '0', '1', '3.5', '{3/4}', '12 个', '3……2', '7:30', '100'])('答案是 %s', (answer) => {
    for (let seed = 0; seed < 30; seed++) {
      const { options } = ownQuestion(own('题', answer), seeded(seed));
      expect(options.length).toBeGreaterThanOrEqual(answer === '7:30' ? 3 : 4);
      expect(new Set(options.map((option) => option.value)).size).toBe(options.length);
      for (const { value } of options) expect(value).not.toMatch(/-|\/0\}|NaN/);
    }
  });
  it('对错和大小', () => {
    expect(ownQuestion(own('1 + 1 = 3', '错'), seeded(1)).options.map((o) => o.value).sort()).toEqual(['对', '错'].sort());
    expect(ownQuestion(own('3 ○ 5', '<'), seeded(1)).options.map((o) => o.value).sort()).toEqual(['<', '=', '>']);
  });
});

it('分数写成竖着的样子，日期和已经写好的不动', () => {
  expect(tidyFractions('1/2 + 3/4，[a]/[b]')).toBe('{1/2} + {3/4}，{[a]/[b]}');
  expect(tidyFractions('{1/2} 2026/12/22 元/千克')).toBe('{1/2} 2026/12/22 元/千克');
  expect(plainFractions('{1/2} + {3/4} = {?/4}')).toBe('1/2 + 3/4 = {?/4}');
  for (const text of ['第{1/2}1 页', '{1/2}/3', '{a/b}']) expect(tidyFractions(plainFractions(text))).toBe(text);
});
