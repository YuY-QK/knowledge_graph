import type { OwnQuestion, Question, Random } from '@kg/core';
import { fillProblem } from './fill.ts';
import { valueKey } from './fraction.ts';
import { shuffle } from './random.ts';
import { prepareVaried } from './varied.ts';
import { autoWrongs } from './wrongs.ts';

export const isVaried = (own: OwnQuestion): boolean => Boolean(own.vars?.trim());

/** 不能出题时说明原因：要有题目、正确答案和最多 3 个错误答案，不能有重复 */
export function ownProblem(own: OwnQuestion): string | null {
  const problem = writingProblem(own);
  if (problem || !isVaried(own)) return problem;
  const varied = prepareVaried(own);
  return varied.ok ? null : varied.message;
}

/** 除了变数题的算式和范围，其他都检查 */
export function writingProblem(own: OwnQuestion): string | null {
  const { prompt, answer, wrong } = own;
  if (!prompt.trim()) return '请写题目';
  if (!answer.trim()) return '请写正确答案';
  if (wrong.length > 3) return '错误答案最多写 3 个';
  if (wrong.some((value) => !value.trim())) return '错误答案不能是空的';
  // 题干要求最简分数时，没约分的写法可以作错误答案
  const lowest = prompt.includes('最简');
  const key = (value: string) => (lowest ? value.trim() : valueKey(value));
  if (new Set([answer, ...wrong].map(key)).size !== wrong.length + 1) return '答案不能重复，相等的两种写法也算重复';
  const unfillable = own.fill ? fillProblem(prompt, answer) : null;
  if (unfillable || isVaried(own)) return unfillable;
  if (/[[【][^\]】]*[a-zA-Z][^\]】]*[\]】]/.test(prompt + answer)) return '用了 [a] 这样会变的数，要在“数字范围”里写它的范围，如 a=2~9';
  if (wrong.length === 0 && !autoWrongs(answer, () => 0.5)) return '请写 1 到 3 个错误答案。只有答案里有数字，或者是对、错这样的，才能自动配';
  return null;
}

/** 固定的选择题变成和自动题一样的格式，选项顺序打乱 */
export function ownQuestion(own: OwnQuestion, random: Random): Question {
  const wrong = own.wrong.length ? own.wrong : (autoWrongs(own.answer, random) ?? []);
  const hint = own.hint?.trim();
  const options = [own.answer, ...wrong].map((value, i) => {
    const figure = own.figures?.[i];
    return { value: value.trim(), correct: i === 0, ...(figure && { figure }) };
  });
  return { prompt: own.prompt.trim(), ...(own.say && { say: own.say }), ...(own.passage && { passage: own.passage }), ...(own.figure && { figure: own.figure }), options: shuffle(random, options), ...(hint && { hint }) };
}

/** 反过来：编辑和导出时写成 1/2，好认。换回去会不一样的，保留原样 */
export function plainFractions(text: string): string {
  const plain = text.replace(/\{([^{}/?]+)\/([^{}/?]+)\}/g, '$1/$2');
  return tidyFractions(plain) === text ? plain : text;
}

/** 1/2 写成竖着的分数 {1/2}，[a]/[b] 也一样。已经写好的、日期这样连着几个斜杠的不动 */
export const tidyFractions = (text: string): string =>
  // 不用“往前看”的正则写法：旧版 Safari 不认，会整个打不开
  text.replace(/(\d+|\[[^[\]]*\])\/(\d+|\[[^[\]]*\])/g, (match, top: string, bottom: string, at: number) => {
    const [before, after] = [text[at - 1] ?? '', text[at + match.length] ?? ''];
    return /[\d/{\].]/.test(before) || /[\d/}[.]/.test(after) ? match : `{${top}/${bottom}}`;
  });
