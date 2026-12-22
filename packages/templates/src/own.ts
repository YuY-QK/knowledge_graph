import type { Question, Random } from '@kg/core';
import { valueKey } from './fraction.ts';
import { shuffle } from './random.ts';

/** 家长自己出的选择题 */
export interface OwnQuestion {
  prompt: string;
  answer: string;
  wrong: string[];
}

/** 不能出题时说明原因：要有题干、正确答案和 1 到 3 个错误答案，不能有重复 */
export function ownProblem({ prompt, answer, wrong }: OwnQuestion): string | null {
  if (!prompt.trim()) return '请写题干';
  if (!answer.trim()) return '请写正确答案';
  if (wrong.length < 1 || wrong.length > 3) return '错误答案要写 1 到 3 个';
  if (wrong.some((value) => !value.trim())) return '错误答案不能是空的';
  // 题干要求最简分数时，没约分的写法可以作错误答案
  const lowest = prompt.includes('最简');
  const key = (value: string) => (lowest ? value.trim() : valueKey(value));
  if (new Set([answer, ...wrong].map(key)).size !== wrong.length + 1) return '答案不能重复，相等的两种写法也算重复';
  return null;
}

/** 变成和自动题一样的格式，选项顺序打乱 */
export function ownQuestion(own: OwnQuestion, random: Random): Question {
  const options = [
    { value: own.answer.trim(), correct: true },
    ...own.wrong.map((value) => ({ value: value.trim(), correct: false })),
  ];
  return { prompt: own.prompt.trim(), options: shuffle(random, options) };
}
