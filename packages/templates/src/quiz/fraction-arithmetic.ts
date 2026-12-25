import { lcm, gcd, raw, reduced } from '../fraction.ts';
import { choices, wrong, type Wrong } from '../options.ts';
import { flag, list, options, str } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';
import type { Question, Random } from '@kg/core';

const SAME = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 16, 18, 20];
const PAIRS = ['2-3', '3-4', '4-6', '2-5', '3-5', '4-5', '6-8', '2-6', '3-6', '4-10'];
const TRIPLES = ['2-3-6', '2-4-8', '3-4-12', '2-3-4', '2-6-3', '4-6-12', '3-6-2'];
const combos = (items: string[]) => options(...items.map((v): [string, string] => [v, `分母 ${v.split('-').join('、')}`]));

const SIMPLEST = '\n结果写成最简分数';
const NOT_REDUCED = '结果还能约分，要约成最简分数';

/** 两个分数时用加还是减：两样都选时加法多一些 */
const isPlus = (params: Params, random: Random): boolean => {
  const ops = list(params, 'ops');
  return ops.length > 1 ? random() < 0.6 : ops[0] === '+';
};

/** 按要不要最简来写结果 */
const writer = (params: Params) => (flag(params, 'reduce') ? reduced : raw);

function sameDenominator(params: Params, random: Random): Question {
  const n = Number(pick(random, list(params, 'denominators')));
  const simplest = flag(params, 'reduce');
  const plus = isPlus(params, random);
  let a = 0;
  let b = 0;
  let r = 0;
  // 要求最简分数时，尽量出结果能约分的
  for (let tries = 0; tries <= 60; tries++) {
    if (plus) {
      a = int(random, 1, n - 2);
      b = int(random, 1, n - 1 - a);
      r = a + b;
    } else {
      a = int(random, 2, n - 1);
      b = int(random, 1, a - 1);
      r = a - b;
    }
    if (!simplest || gcd(r, n) > 1) break;
  }
  const write = writer(params);
  const wrongSign = plus ? false : wrong(write(a + b, n), 'wrong-sign', '这是减法，分子要相减');
  const wrongs: (Wrong | false)[] = simplest
    ? [
        gcd(r, n) > 1 && wrong(raw(r, n), 'not-reduced', NOT_REDUCED),
        wrongSign || wrong(reduced(r, 2 * n), 'added-denominators', '分母不变，只把分子相加'),
        wrong(reduced(r + 1, n)),
      ]
    : plus
      ? [wrong(raw(r, 2 * n), 'added-denominators', '分母不用相加：平均分的份数没有变'), wrong(raw(a * b, n), 'multiplied', '是相加，不是相乘')]
      : [wrongSign];
  return choices(random, {
    prompt: `${raw(a, n)} ${plus ? '+' : '−'} ${raw(b, n)} = （ ）${simplest ? SIMPLEST : ''}`,
    answer: write(r, n),
    wrongs,
    fill: () => write(int(random, 1, n - 1), n),
    spare: (i) => write(i, n),
    exactForm: simplest,
  });
}

function differentDenominators(params: Params, random: Random): Question {
  let [b, d] = pick(random, list(params, 'pairs')).split('-').map(Number) as [number, number];
  let a = int(random, 1, b - 1);
  let c = int(random, 1, d - 1);
  let plus = isPlus(params, random);
  const L = lcm(b, d);
  // 相等的两个数相减得 0，改成加；小减大时换个位置
  if (!plus && (a * L) / b === (c * L) / d) plus = true;
  if (!plus && a / b < c / d) [a, b, c, d] = [c, d, a, b];
  const A = (a * L) / b;
  const C = (c * L) / d;
  const r = plus ? A + C : A - C;
  const n1 = plus ? a + c : Math.abs(a - c);
  const d1 = plus ? b + d : Math.abs(b - d);
  const write = writer(params);
  const simplest = flag(params, 'reduce');
  return choices(random, {
    prompt: `${raw(a, b)} ${plus ? '+' : '−'} ${raw(c, d)} = （ ）${simplest ? SIMPLEST : ''}`,
    answer: write(r, L),
    wrongs: [
      n1 > 0 && d1 > 0 && n1 * L !== r * d1 && wrong(raw(n1, d1), 'no-common-denominator', '分母不同，不能直接把分子、分母相加减，要先通分'),
      n1 > 0 && n1 !== r && wrong(raw(n1, L), 'numerator-not-scaled', '通分时，分子也要乘同样的数'),
      simplest && gcd(r, L) > 1 && wrong(raw(r, L), 'not-reduced', NOT_REDUCED),
    ],
    fill: () => write(int(random, 1, 2 * L), L),
    spare: (i) => write(i, L),
    exactForm: simplest,
  });
}

/** 三个分数：先加后减 */
function threeTerms(params: Params, random: Random): Question {
  let [a, b, c, d, e, f, L, r] = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let tries = 0; tries <= 60 && r <= 0; tries++) {
    [b, d, f] = pick(random, list(params, 'triples')).split('-').map(Number) as [number, number, number];
    a = int(random, 1, b - 1);
    c = int(random, 1, d - 1);
    e = int(random, 1, f - 1);
    L = lcm(lcm(b, d), f);
    r = (a * L) / b + (c * L) / d - (e * L) / f;
  }
  if (r <= 0) {
    // 前两个取最大、减数取最小，一定是正数
    [a, c, e] = [b - 1, d - 1, 1];
    r = (a * L) / b + (c * L) / d - (e * L) / f;
  }
  const A = (a * L) / b;
  const C = (c * L) / d;
  const E = (e * L) / f;
  const firstSign = Math.abs(A - C - E);
  const write = writer(params);
  const simplest = flag(params, 'reduce');
  return choices(random, {
    prompt: `${raw(a, b)} + ${raw(c, d)} − ${raw(e, f)} = （ ）${simplest ? SIMPLEST : ''}`,
    answer: write(r, L),
    wrongs: [
      wrong(write(A + C + E, L), 'last-sign', '最后一步是减法，符号别看错'),
      firstSign > 0 && firstSign !== r && wrong(write(firstSign, L), 'first-sign', '第一个符号是加号'),
      simplest && gcd(r, L) > 1 && wrong(raw(r, L), 'not-reduced', NOT_REDUCED),
    ],
    fill: () => write(int(random, 1, 2 * L), L),
    spare: (i) => write(i, L),
    exactForm: simplest,
  });
}

const FORMS = { same: sameDenominator, different: differentDenominators, mixed: threeTerms };

export const fractionArithmetic: QuizTemplate = {
  id: 'fraction-arithmetic',
  name: '分数加减',
  description: '同分母、异分母或三个分数的加减',
  params: [
    {
      key: 'form',
      label: '题目样式',
      kind: 'choice',
      options: options(['same', '同分母，两个数'], ['different', '异分母，两个数'], ['mixed', '三个数，先加后减']),
      default: 'same',
    },
    { key: 'ops', label: '运算（两个数时用）', kind: 'multi', options: options(['+', '加法'], ['-', '减法']), default: ['+', '-'] },
    { key: 'denominators', label: '分母（同分母时用）', kind: 'multi', options: options(...SAME), default: ['5', '6', '7', '8', '9'] },
    { key: 'pairs', label: '分母组合（异分母时用）', kind: 'multi', options: combos(PAIRS), default: PAIRS },
    { key: 'triples', label: '分母组合（三个数时用）', kind: 'multi', options: combos(TRIPLES), default: TRIPLES },
    { key: 'reduce', label: '结果要写成最简分数', kind: 'toggle', default: false },
  ],
  mistakes: [
    { id: 'added-denominators', label: '分母也相加了' },
    { id: 'multiplied', label: '把加法算成乘法' },
    { id: 'wrong-sign', label: '减法算成加法' },
    { id: 'not-reduced', label: '结果没有约分' },
    { id: 'no-common-denominator', label: '没通分就直接加减' },
    { id: 'numerator-not-scaled', label: '通分时分子没有跟着变' },
    { id: 'last-sign', label: '最后一步的减号看成加号' },
    { id: 'first-sign', label: '第一步的加号看成减号' },
  ],
  generate(params, random) {
    return FORMS[str(params, 'form') as keyof typeof FORMS](params, random);
  },
};
