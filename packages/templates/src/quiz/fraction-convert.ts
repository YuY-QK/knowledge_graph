import type { Question, Random } from '@kg/core';
import { gcd, lcm, raw } from '../fraction.ts';
import { choices, near, wrong } from '../options.ts';
import { list, options, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

const FRACTIONS = ['1-2', '2-3', '3-4', '1-3', '2-5', '3-5', '4-5', '5-6', '3-8', '5-8'];
const PAIRS = ['4-6', '6-8', '4-10', '6-9', '8-12', '3-4', '2-5', '6-10', '9-12'];
const pickTwo = (params: Params, key: string, random: Random) => pick(random, list(params, key)).split('-').map(Number) as [number, number];

const KINDS: Record<string, { label: string; make(params: Params, random: Random): Question }> = {
  'fill-numerator': {
    label: '分母变了，填分子',
    make(params, random) {
      const b = int(random, ...range(params, 'denominator'));
      const a = int(random, 1, b - 1);
      const k = int(random, ...range(params, 'factor'));
      const D = b * k;
      return choices(random, {
        prompt: `${raw(a, b)} = ${raw('?', D)}，方框里填几？`,
        answer: a * k,
        wrongs: [
          wrong(a, 'numerator-not-scaled', `分母乘了 ${k}，分子也要乘 ${k}`),
          wrong(a + D - b, 'added-not-multiplied', '要同时乘相同的数，不是同时加'),
          wrong(a * (k + 1), 'wrong-multiplier', `分母乘的是 ${k}，分子也只能乘 ${k}`),
        ],
        ...near(random, a * k, 1),
      });
    },
  },
  reduce: {
    label: '约分',
    make(params, random) {
      const [p, q] = pickTwo(params, 'fractions', random);
      const m = Number(pick(random, list(params, 'multipliers')));
      const f = [2, 3].find((d) => m % d === 0)!;
      return choices(random, {
        prompt: `把 ${raw(p * m, q * m)} 约成最简分数`,
        answer: raw(p, q),
        wrongs: [
          wrong(raw((p * m) / f, (q * m) / f), 'not-fully-reduced', `还能再约：用最大公因数 ${m} 一次约完`),
          wrong(raw(p * m, q), 'one-side-only', `分子也要除以 ${m}`),
          wrong(raw(q, p), 'swapped', '分子分母别写反了'),
        ],
        fill: () => raw(p + int(random, 1, 2), q),
        spare: (i) => raw(p + i, q),
        exactForm: true,
      });
    },
  },
  lcd: {
    label: '通分时最小的公分母',
    make(params, random) {
      const [b, d] = pickTwo(params, 'pairs', random);
      const L = lcm(b, d);
      // 用最简分数，“最小的公分母”才没有歧义
      const top = (m: number) => {
        const coprime = Array.from({ length: m - 1 }, (_, i) => i + 1).filter((x) => gcd(x, m) === 1);
        return pick(random, coprime);
      };
      const a = top(b);
      const c = top(d);
      return choices(random, {
        prompt: `把 ${raw(a, b)} 和 ${raw(c, d)} 通分，最小的公分母是（ ）`,
        answer: L,
        wrongs: [
          L !== b * d && wrong(b * d, 'product-not-least', `${b} × ${d} 也能作公分母，但不是最小的`),
          wrong(b + d, 'sum-as-denominator', '公分母要是两个分母的公倍数'),
          wrong(gcd(b, d), 'gave-gcd', '这是最大公因数，公分母要用最小公倍数'),
        ],
        ...near(random, L, 2),
      });
    },
  },
  convert: {
    label: '化成指定分母',
    make(params, random) {
      const [b, d] = pickTwo(params, 'pairs', random);
      const L = lcm(b, d);
      const a = int(random, 1, b - 1);
      const k = L / b;
      return choices(random, {
        prompt: `把 ${raw(a, b)} 化成分母是 ${L} 的分数`,
        answer: raw(a * k, L),
        wrongs: [
          wrong(raw(a, L), 'numerator-not-scaled', `分母乘了 ${k}，分子也要乘 ${k}`),
          wrong(raw(a + L - b, L), 'added-not-multiplied', '要同时乘相同的数，不是同时加'),
          wrong(raw(a * k + 1, L)),
        ],
        fill: () => raw(int(random, 1, L - 1), L),
        spare: (i) => raw(i, L),
      });
    },
  },
};

export const fractionConvert: QuizTemplate = {
  id: 'fraction-convert',
  name: '分数变形',
  description: '按分数的基本性质填分子、约分、通分',
  params: [
    { key: 'ask', label: '问什么', kind: 'multi', options: Object.entries(KINDS).map(([value, kind]) => ({ value, label: kind.label })), default: ['fill-numerator'] },
    { key: 'denominator', label: '原来的分母范围（填分子时用）', kind: 'range', min: 2, max: 20, default: [2, 6] },
    { key: 'factor', label: '扩大的倍数范围（填分子时用）', kind: 'range', min: 2, max: 10, default: [2, 4] },
    { key: 'fractions', label: '约成的最简分数（约分时用）', kind: 'multi', options: options(...FRACTIONS.map((v): [string, string] => [v, v.replace('-', '/')])), default: FRACTIONS },
    { key: 'multipliers', label: '分子分母同乘的数（约分时用）', kind: 'multi', options: options(4, 6, 8, 9, 10, 12), default: ['4', '6', '8', '9'] },
    { key: 'pairs', label: '两个分母（通分时用）', kind: 'multi', options: options(...PAIRS.map((v): [string, string] => [v, v.replace('-', ' 和 ')])), default: PAIRS },
  ],
  mistakes: [
    { id: 'numerator-not-scaled', label: '分子没有跟着变' },
    { id: 'added-not-multiplied', label: '同时加而不是同时乘' },
    { id: 'wrong-multiplier', label: '分子分母乘的数不一样' },
    { id: 'not-fully-reduced', label: '没有约到最简' },
    { id: 'one-side-only', label: '只约了分母' },
    { id: 'swapped', label: '分子分母写反' },
    { id: 'product-not-least', label: '把分母之积当成最小公分母' },
    { id: 'sum-as-denominator', label: '把分母之和当成公分母' },
    { id: 'gave-gcd', label: '用了最大公因数' },
  ],
  generate(params, random) {
    return KINDS[pick(random, list(params, 'ask'))]!.make(params, random);
  },
};
