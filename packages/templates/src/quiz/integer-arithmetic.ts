import type { VisualSpec } from '@kg/core';
import { choices, near, wrong, type Wrong } from '../options.ts';
import { flag, options, range, str } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

type Wrongs = (a: number, b: number) => (Wrong | false)[];

interface Operation {
  symbol: string;
  apply(a: number, b: number): number;
  /** 个位要进位或退位；没有这个说法的运算不写 */
  carries?(a: number, b: number): boolean;
  /** 补充选项的下限 */
  floor: number;
  wrongs: Wrongs;
}

// 加一种运算在这里加一项
const OPERATIONS: Record<string, Operation> = {
  '+': {
    symbol: '+',
    apply: (a, b) => a + b,
    carries: (a, b) => (a % 10) + (b % 10) >= 10,
    floor: 0,
    wrongs: (a, b) => [wrong(Math.abs(a - b), 'other-operation', '这是加法，要合起来')],
  },
  '-': {
    symbol: '−',
    apply: (a, b) => a - b,
    carries: (a, b) => a % 10 < b % 10,
    floor: 0,
    wrongs: (a, b) => [wrong(a + b, 'other-operation', `这是减法，要拿走 ${b} 个`)],
  },
  '×': {
    symbol: '×',
    apply: (a, b) => a * b,
    floor: 1,
    wrongs: (a, b) => [
      wrong(a + b, 'other-operation', `这是乘法：${a} × ${b} 表示 ${b} 个 ${a} 相加`),
      wrong(a * b + a, 'table-slip', '口诀再背一背'),
      wrong(a * b - b, 'table-slip', '口诀再背一背'),
    ],
  },
};

interface Method {
  label: string;
  /** 各种运算的常见错误，代替上面运算自带的那一组；没写的运算不能用这种算法 */
  wrongs: Record<string, Wrongs>;
  /** 数的范围不合适时的说明 */
  check?(params: Params): string | null;
  /** 补充选项的下限，不写就用运算自带的 */
  floor?: number;
}

const oneDigitCarry = (params: Params) => {
  const [aMin, aMax] = range(params, 'a');
  const [bMin, bMax] = range(params, 'b');
  const fits = aMin >= 1 && bMin >= 1 && aMax <= 9 && bMax <= 9 && range(params, 'result')[0] >= 11;
  return fits ? null : '凑十法只用于一位数相加：两个数填 1 到 9，得数最小填 11 或更大';
};

/** 口算时，把几加减到了另一个数位上 */
const misplaced = (b: number, sign: 1 | -1, a: number): Wrong | false => {
  const shifted = b < 10 ? b * 10 : b % 10 === 0 ? b / 10 : 0;
  if (!shifted || a + sign * shifted < 0) return false;
  const word = sign > 0 ? '加' : '减';
  return wrong(
    a + sign * shifted,
    'wrong-place',
    b < 10 ? `${b} 是 ${b} 个一，要和个位上的数相${word}` : `${b} 是 ${b / 10} 个十，要和十位上的数相${word}`,
  );
};

// 加一种算法在这里加一项
const METHODS: Record<string, Method> = {
  'make-ten': {
    label: '凑十法（拆第二个数）',
    check: oneDigitCarry,
    // 凑十的题得数都过了十，补充选项也不小于 10
    floor: 10,
    wrongs: {
      '+': (a, b) => {
        const need = 10 - a;
        return need === 1
          ? [
              wrong(10 + b, 'forgot-to-split', `把 ${a} 当成 10 了：要从 ${b} 里拿出 1 补给 ${a}`),
              wrong(a + b - 1, 'took-wrong', `凑十时，从 ${b} 里只要拿 1 个`),
            ]
          : [
              wrong(10 + b, 'forgot-to-split', `${a} 差 ${need} 才凑成 10，要从 ${b} 里拿出 ${need}`),
              wrong(a + b - 1, 'took-wrong', '凑成十以后，看看还剩几'),
            ];
      },
    },
  },
  swap: {
    label: '交换位置再凑十',
    check: oneDigitCarry,
    floor: 10,
    wrongs: {
      '+': (a, b) => [
        wrong(a + b - 10, 'forgot-ten', '别忘了凑成的那个十'),
        wrong(a + b + 1, 'swap-slip', `换个位置想：${b} + ${a}`),
      ],
    },
  },
  'break-ten': {
    label: '破十法（十几减几）',
    check(params) {
      const [aMin, aMax] = range(params, 'a');
      const [bMin, bMax] = range(params, 'b');
      return aMin >= 11 && aMax <= 18 && bMin >= 2 && bMax <= 9 && flag(params, 'carry')
        ? null
        : '破十法只用于十几减几：第一个数填 11 到 18，第二个数填 2 到 9，并打开“只出要进位或退位的题”';
    },
    wrongs: {
      '-': (a, b) => [
        wrong(b - (a % 10), 'reversed-ones', `个位 ${a % 10} 减 ${b} 不够减，不能倒过来减，要从 10 里减`),
        wrong(10 - b, 'forgot-ones', `10 − ${b} = ${10 - b}，别忘了再加上个位的 ${a % 10}`),
        wrong(a - b + 1, 'count-slip', `想加算减：${b} 加几等于 ${a}？`),
      ],
    },
  },
  mental: {
    label: '口算（看清几个十、几个一）',
    wrongs: { '+': (a, b) => [misplaced(b, 1, a)], '-': (a, b) => [misplaced(b, -1, a)] },
  },
  column: {
    label: '笔算（列竖式）',
    wrongs: {
      '+': (a, b) =>
        (a % 10) + (b % 10) >= 10
          ? [wrong(a + b - 10, 'forgot-carry', '个位相加满十，要向十位进 1')]
          : [wrong(a + b + 10, 'extra-carry', '个位相加没有满十，不用进 1')],
      '-': (a, b) => {
        const [ones, taken] = [a % 10, b % 10];
        if (ones >= taken) return [a - b >= 10 && wrong(a - b - 10, 'extra-borrow', '个位够减，不用从十位退 1')];
        return [
          wrong(a - b + 10, 'forgot-borrow', '个位不够减，从十位退了 1，十位上要少 1'),
          wrong(a - ones - (b - taken) + taken - ones, 'reversed-ones', `个位 ${ones} 减 ${taken} 不够减，不能倒过来减`),
        ];
      },
    },
  },
};

/** 整十数的要求 */
const TENS: Record<string, { label: string; fits(a: number, b: number): boolean }> = {
  any: { label: '不限', fits: () => true },
  second: { label: '第二个数是整十数', fits: (_, b) => b % 10 === 0 },
  both: { label: '两个数都是整十数', fits: (a, b) => a % 10 === 0 && b % 10 === 0 },
};

/** 符合条件的第二个数，按第一个数分组 */
function candidates(params: Params): [number, number[]][] {
  const op = OPERATIONS[str(params, 'op')]!;
  const [aMin, aMax] = range(params, 'a');
  const [bMin, bMax] = range(params, 'b');
  const [low, high] = range(params, 'result');
  const carry = flag(params, 'carry');
  const { fits } = TENS[str(params, 'tens')]!;
  const groups: [number, number[]][] = [];
  for (let a = aMin; a <= aMax; a++) {
    const seconds: number[] = [];
    for (let b = bMin; b <= bMax; b++) {
      const result = op.apply(a, b);
      if (result >= low && result <= high && fits(a, b) && (!carry || op.carries!(a, b))) seconds.push(b);
    }
    if (seconds.length) groups.push([a, seconds]);
  }
  return groups;
}

export const integerArithmetic: QuizTemplate = {
  id: 'integer-arithmetic',
  name: '整数计算',
  description: '整数的加法、减法、乘法算式',
  params: [
    { key: 'op', label: '运算', kind: 'choice', options: options(['+', '加法'], ['-', '减法'], ['×', '乘法']), default: '+' },
    { key: 'a', label: '第一个数的范围', kind: 'range', min: 0, max: 99, default: [1, 9] },
    { key: 'b', label: '第二个数的范围', kind: 'range', min: 0, max: 99, default: [1, 9] },
    { key: 'result', label: '得数的范围', kind: 'range', min: 0, max: 10000, default: [0, 10000] },
    { key: 'carry', label: '只出要进位或退位的题', kind: 'toggle', default: false },
    { key: 'tens', label: '整十数', kind: 'choice', options: Object.entries(TENS).map(([value, t]) => ({ value, label: t.label })), default: 'any' },
    {
      key: 'method',
      label: '针对哪种算法提示错误',
      kind: 'choice',
      options: options(['plain', '直接算'], ...Object.entries(METHODS).map(([value, m]): [string, string] => [value, m.label])),
      default: 'plain',
    },
    { key: 'visual', label: '配图', kind: 'choice', options: options(['none', '不配图'], ['dots', '圆点图'], ['ten-frame', '十格图']), default: 'none' },
  ],
  mistakes: [
    { id: 'other-operation', label: '算成了别的运算' },
    { id: 'table-slip', label: '口诀记错' },
    { id: 'forgot-to-split', label: '把第一个数当成了 10' },
    { id: 'took-wrong', label: '凑十以后剩下的数算错' },
    { id: 'forgot-ten', label: '忘了凑成的那个十' },
    { id: 'swap-slip', label: '多数了 1' },
    { id: 'reversed-ones', label: '个位不够减，倒过来减了' },
    { id: 'forgot-ones', label: '从 10 里减完，忘了加上个位' },
    { id: 'count-slip', label: '少减了 1' },
    { id: 'wrong-place', label: '十位和个位弄混' },
    { id: 'forgot-carry', label: '忘了进位' },
    { id: 'extra-carry', label: '不该进位却进了位' },
    { id: 'forgot-borrow', label: '退位后十位忘了减 1' },
    { id: 'extra-borrow', label: '不该退位却退了位' },
    { id: 'tens-as-ones', label: '把几个十写成了几' },
  ],
  check(params) {
    const op = str(params, 'op');
    const [aMin, aMax] = range(params, 'a');
    const [bMin, bMax] = range(params, 'b');
    const visual = str(params, 'visual');
    if (flag(params, 'carry') && !OPERATIONS[op]!.carries) return '乘法没有进位、退位的选项，请关掉';
    const method = METHODS[str(params, 'method')];
    if (method && !method.wrongs[op]) return `“${method.label}”不能用在这种运算上，请换一种算法`;
    const problem = method?.check?.(params);
    if (problem) return problem;
    if (visual !== 'none' && op !== '+') return '配图只支持加法';
    if (visual === 'dots' && (aMin < 1 || bMin < 1 || aMax > 30 || bMax > 30)) return '配圆点图时，两个数要在 1 到 30 之间';
    if (visual === 'ten-frame' && (aMax > 10 || bMax > 10)) return '配十格图时，两个数都不能超过 10';
    return candidates(params).length ? null : '这些范围里一道题也出不了，请放宽数的范围或得数的范围';
  },
  generate(params, random) {
    const id = str(params, 'op');
    const op = OPERATIONS[id]!;
    const method = METHODS[str(params, 'method')];
    const [a, seconds] = pick(random, candidates(params));
    const b = seconds[int(random, 0, seconds.length - 1)]!;
    const visual = str(params, 'visual');
    const pictures: Record<string, VisualSpec> = {
      dots: { type: 'dots', count: a, second: b },
      'ten-frame': { type: 'ten-frame', a, b },
    };
    const answer = op.apply(a, b);
    const wrongs = (method?.wrongs[id] ?? op.wrongs)(a, b);
    const allTens = str(params, 'tens') === 'both' && op.carries !== undefined;
    return choices(random, {
      prompt: `${a} ${op.symbol} ${b} = （ ）`,
      visual: pictures[visual],
      answer,
      wrongs: allTens ? [...wrongs, answer > 0 && wrong(answer / 10, 'tens-as-ones', `得数是 ${answer / 10} 个十，也就是 ${answer}`)] : wrongs,
      ...near(random, answer, method?.floor ?? op.floor, allTens ? 10 : 1),
    });
  },
};
