import type { Question, Random } from '@kg/core';
import { decimal, fixed } from '../decimal.ts';
import { choices, wrong } from '../options.ts';
import { list } from '../params.ts';
import { int, pick } from '../random.ts';
import type { QuizTemplate } from '../types.ts';

/** 两位数，末位不是 0 */
const twoDigits = (random: Random) => int(random, 1, 9) * 10 + int(random, 1, 9);

/** 乘起来正好是整数的两个数：第一个的数字、小数位数，第二个数 */
const PAIRS = [
  [25, 1, 4],
  [25, 2, 4],
  [125, 1, 8],
  [125, 2, 8],
  [5, 1, 2],
] as const;

// 加一种简便算法在这里加一项
const ASKS: Record<string, { label: string; make(random: Random): Question }> = {
  associate: {
    label: '先乘能凑整的两个数',
    make(random) {
      const [n, places, m] = pick(random, PAIRS);
      const middle = twoDigits(random);
      const whole = Number(decimal(n * m, places));
      const hint = `先算 ${fixed(n, places)} × ${m} = ${whole}，再乘 ${fixed(middle, 1)}`;
      return choices(random, {
        prompt: `${fixed(n, places)} × ${fixed(middle, 1)} × ${m} = （ ）`,
        answer: decimal(middle * whole, 1),
        wrongs: [wrong(decimal(middle * whole, 2), 'wrong-round', hint), wrong(decimal(middle * whole, 0), 'wrong-round', hint)],
        fill: () => decimal((middle + pick(random, [-2, -1, 1, 2])) * whole, 1),
        spare: (i) => decimal((middle + i) * whole, 1),
      });
    },
  },
  distribute: {
    label: '有相同的数，先把另外两个数加起来',
    make(random) {
      const same = twoDigits(random);
      const first = twoDigits(random);
      const second = 100 - first;
      const [a, b, c] = [fixed(same, 1), fixed(first, 1), fixed(second, 1)];
      const hint = `两个乘法里都有 ${a}，先算 ${b} + ${c} = 10，再乘 ${a}`;
      return choices(random, {
        prompt: `${a} × ${b} + ${a} × ${c} = （ ）`,
        answer: same,
        wrongs: [
          wrong(decimal(same, 1), 'wrong-round', hint),
          wrong(decimal(same * first, 2), 'dropped-part', `这只是 ${a} × ${b}，后面的 ${a} × ${c} 还没算`),
          wrong(same * 10, 'wrong-round', hint),
        ],
        fill: () => Math.max(1, same + pick(random, [-2, -1, 1, 2])),
        spare: (i) => same + i,
      });
    },
  },
  split: {
    label: '把接近整数的数拆开',
    make(random) {
      const whole = pick(random, [1, 10]);
      const extra = int(random, 1, 3);
      const times = twoDigits(random);
      // 1.02 = 1 + 0.02，10.2 = 10 + 0.2
      const [near, part] = whole === 1 ? [fixed(100 + extra, 2), fixed(extra, 2)] : [fixed(100 + extra, 1), fixed(extra, 1)];
      const places = whole === 1 ? 2 : 1;
      return choices(random, {
        prompt: `${near} × ${times} = （ ）`,
        answer: decimal((100 + extra) * times, places),
        wrongs: [
          wrong(whole * times, 'dropped-part', `${near} = ${whole} + ${part}，还要加上 ${part} × ${times}`),
          wrong(decimal(100 * times + extra, places), 'dropped-part', `${part} 也要乘 ${times}`),
        ],
        fill: () => decimal((100 + extra) * times + pick(random, [-10, -1, 1, 10]), places),
        spare: (i) => decimal((100 + extra) * times + i, places),
      });
    },
  },
};

export const decimalLaws: QuizTemplate = {
  id: 'decimal-laws',
  name: '小数的简便计算',
  description: '用乘法的运算定律，让小数乘法更好算',
  params: [{ key: 'ask', label: '哪几种算法', kind: 'multi', options: Object.entries(ASKS).map(([value, a]) => ({ value, label: a.label })), default: Object.keys(ASKS) }],
  mistakes: [
    { id: 'wrong-round', label: '凑整的结果算错' },
    { id: 'dropped-part', label: '漏乘了一部分' },
  ],
  generate: (params, random) => ASKS[pick(random, list(params, 'ask'))]!.make(random),
};
