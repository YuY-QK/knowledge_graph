import type { Question, Random } from '@kg/core';
import { gcd, lcm } from '../fraction.ts';
import { choices, near, wrong } from '../options.ts';
import { list, options } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

const BASES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const NUMBERS = [8, 10, 12, 16, 18, 20, 24, 28, 30, 32, 36, 40, 42, 48];
const LCM_PAIRS = ['4-6', '3-4', '6-8', '4-10', '6-9', '2-5', '8-12', '3-5', '6-10', '4-5', '9-12'];
const GCD_PAIRS = ['12-18', '8-12', '9-15', '16-24', '10-15', '14-21', '12-16', '18-27', '20-30'];
const pairs = (items: string[]) => options(...items.map((v): [string, string] => [v, v.replace('-', ' 和 ')]));
const pickPair = (params: Params, key: string, random: Random) => pick(random, list(params, key)).split('-').map(Number) as [number, number];

const KINDS: Record<string, { label: string; make(params: Params, random: Random): Question }> = {
  multiple: {
    label: '哪个是倍数',
    make(params, random) {
      const k = Number(pick(random, list(params, 'bases')));
      const c = k * int(random, 2, 9);
      const factor = [2, 3, 4].find((d) => k % d === 0 && d < k) ?? 1;
      const notMultiple = (v: number) => (v % k === 0 ? v + 1 : v);
      return choices(random, {
        prompt: `下面哪个数是 ${k} 的倍数？`,
        answer: c,
        wrongs: [
          wrong(factor, 'factor-for-multiple', `${factor} 是 ${k} 的因数，不是倍数`),
          ...[1, -1, 2, -2].map((d) => (c + d) % k !== 0 && wrong(c + d, 'not-divisible', `${c + d} 不能被 ${k} 整除`)),
        ],
        fill: () => notMultiple(int(random, 2, 80)),
        spare: (i) => notMultiple(c + i),
      });
    },
  },
  factor: {
    label: '哪个是因数',
    make(params, random) {
      const m = Number(pick(random, list(params, 'numbers')));
      const factors: number[] = [];
      for (let d = 2; d < m; d++) if (m % d === 0) factors.push(d);
      const notFactor = (v: number) => (m % v === 0 ? m + 1 : v);
      return choices(random, {
        prompt: `下面哪个数是 ${m} 的因数？`,
        answer: pick(random, factors),
        wrongs: [wrong(m * 2, 'multiple-for-factor', `${m * 2} 是 ${m} 的倍数，不是因数`)],
        fill: () => notFactor(int(random, 2, m - 1)),
        spare: (i) => m + i,
      });
    },
  },
  lcm: {
    label: '最小公倍数',
    make(params, random) {
      const [a, b] = pickPair(params, 'lcmPairs', random);
      const least = lcm(a, b);
      const max = Math.max(a, b);
      return choices(random, {
        prompt: `${a} 和 ${b} 的最小公倍数是（ ）`,
        answer: least,
        wrongs: [
          least !== a * b && wrong(a * b, 'product-not-least', `${a} × ${b} = ${a * b} 是公倍数，但不是最小的`),
          wrong(gcd(a, b), 'gave-gcd', '这是最大公因数，别弄混了'),
          least !== max && wrong(max, 'not-common-multiple', `${max} 不是 ${Math.min(a, b)} 的倍数`),
          wrong(least * 2, 'not-least', '这是公倍数，但不是最小的'),
        ],
        ...near(random, least, 2),
      });
    },
  },
  gcd: {
    label: '最大公因数',
    make(params, random) {
      const [a, b] = pickPair(params, 'gcdPairs', random);
      const greatest = gcd(a, b);
      const smaller = [2, 3, 5].find((d) => greatest % d === 0 && d < greatest);
      const min = Math.min(a, b);
      return choices(random, {
        prompt: `${a} 和 ${b} 的最大公因数是（ ）`,
        answer: greatest,
        wrongs: [
          wrong(lcm(a, b), 'gave-lcm', '这是最小公倍数，别弄混了'),
          smaller !== undefined && wrong(smaller, 'not-greatest', `${smaller} 是公因数，但不是最大的`),
          wrong(min, 'not-common-factor', `${min} 不是 ${Math.max(a, b)} 的因数`),
          wrong(1, 'not-greatest', '1 是公因数，但不是最大的'),
        ],
        ...near(random, greatest, 1),
      });
    },
  },
};

export const factorMultiple: QuizTemplate = {
  id: 'factor-multiple',
  name: '因数和倍数',
  description: '找因数、找倍数，求最小公倍数和最大公因数',
  params: [
    { key: 'ask', label: '问什么', kind: 'multi', options: Object.entries(KINDS).map(([value, kind]) => ({ value, label: kind.label })), default: ['multiple', 'factor'] },
    { key: 'bases', label: '问谁的倍数', kind: 'multi', options: options(...BASES), default: ['3', '4', '6', '8', '9'] },
    { key: 'numbers', label: '问谁的因数', kind: 'multi', options: options(...NUMBERS), default: ['12', '18', '20', '24', '30'] },
    { key: 'lcmPairs', label: '求最小公倍数的数对', kind: 'multi', options: pairs(LCM_PAIRS), default: LCM_PAIRS },
    { key: 'gcdPairs', label: '求最大公因数的数对', kind: 'multi', options: pairs(GCD_PAIRS), default: GCD_PAIRS },
  ],
  mistakes: [
    { id: 'factor-for-multiple', label: '把因数当成倍数' },
    { id: 'not-divisible', label: '选了除不尽的数' },
    { id: 'multiple-for-factor', label: '把倍数当成因数' },
    { id: 'product-not-least', label: '把两数之积当成最小公倍数' },
    { id: 'gave-gcd', label: '答成了最大公因数' },
    { id: 'not-common-multiple', label: '不是两个数的公倍数' },
    { id: 'not-least', label: '是公倍数但不是最小的' },
    { id: 'gave-lcm', label: '答成了最小公倍数' },
    { id: 'not-greatest', label: '是公因数但不是最大的' },
    { id: 'not-common-factor', label: '不是两个数的公因数' },
  ],
  generate(params, random) {
    return KINDS[pick(random, list(params, 'ask'))]!.make(params, random);
  },
};
