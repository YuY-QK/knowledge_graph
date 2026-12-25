import type { Option, Question, Random, VisualSpec } from '@kg/core';
import { valueKey } from './fraction.ts';
import { pick, shuffle } from './random.ts';

export interface Wrong {
  value: string | number;
  mistake?: string;
  hint?: string;
}

export const wrong = (value: string | number, mistake?: string, hint?: string): Wrong => ({ value, mistake, hint });

interface Choices {
  prompt: string;
  visual?: VisualSpec;
  answer: string | number;
  /** 来自常见错误的选项，按重要程度排；不成立的写 false */
  wrongs: (Wrong | false)[];
  /** 常见错误不够三个时，随机补一个 */
  fill(): string | number;
  /** 随机一直补不上时按顺序找，i 从 1 开始；要保证找得到 */
  spare(i: number): string | number;
  /** 题干规定了写法（最简分数、保留几位小数）：和答案相等但写法不对的，可以有一个作错误选项 */
  exactForm?: boolean;
}

/** 组装一道题：一个正确、三个错误，值不重复，顺序打乱 */
export function choices(random: Random, { prompt, visual, answer, wrongs, fill, spare, exactForm }: Choices): Question {
  const right = String(answer);
  const rightKey = valueKey(right);
  const options: Option[] = [{ value: right, correct: true }];
  const texts = new Set([right]);
  const keys = new Set([rightKey]);
  let sameValue = false;
  const add = (item: Wrong, common: boolean) => {
    const value = String(item.value);
    const key = valueKey(value);
    // 0 参与运算时，有的常见错误会算出负数，小学题里不出现
    if (options.length >= 4 || texts.has(value) || value.startsWith('-')) return;
    if (keys.has(key)) {
      if (!common || !exactForm || key !== rightKey || sameValue) return;
      sameValue = true;
    }
    texts.add(value);
    keys.add(key);
    options.push({ value, correct: false, ...(item.mistake && { mistake: item.mistake }), ...(item.hint && { hint: item.hint }) });
  };
  for (const item of wrongs) if (item) add(item, true);
  for (let i = 0; options.length < 4 && i < 60; i++) add({ value: fill() }, false);
  for (let i = 1; options.length < 4 && i <= 1000; i++) add({ value: spare(i) }, false);
  if (options.length < 4) throw new Error(`凑不出 4 个选项：${prompt}`);
  return { prompt, ...(visual && { visual }), options: shuffle(random, options) };
}

/** 整数答案的补充选项：在答案附近，不小于 min；整十数的题 step 用 10 */
export const near = (random: Random, n: number, min = 0, step = 1) => ({
  fill: () => Math.max(min, n + step * pick(random, [-3, -2, -1, 1, 2, 3])),
  spare: (i: number) => n + step * i,
});
