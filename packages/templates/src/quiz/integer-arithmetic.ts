import type { VisualSpec } from '@kg/core';
import { choices, near, wrong, type Wrong } from '../options.ts';
import { flag, options, range, str } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

interface Operation {
  symbol: string;
  apply(a: number, b: number): number;
  /** 个位要进位或退位；没有这个说法的运算不写 */
  carries?(a: number, b: number): boolean;
  /** 补充选项的下限 */
  floor: number;
  wrongs(a: number, b: number): Wrong[];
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

// 凑十法的常见错误，代替上面加法的那一组
const METHODS: Record<string, (a: number, b: number) => Wrong[]> = {
  'make-ten': (a, b) => {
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
  swap: (a, b) => [
    wrong(a + b - 10, 'forgot-ten', '别忘了凑成的那个十'),
    wrong(a + b + 1, 'swap-slip', `换个位置想：${b} + ${a}`),
  ],
};

/** 符合条件的第二个数，按第一个数分组 */
function candidates(params: Params): [number, number[]][] {
  const op = OPERATIONS[str(params, 'op')]!;
  const [aMin, aMax] = range(params, 'a');
  const [bMin, bMax] = range(params, 'b');
  const [low, high] = range(params, 'result');
  const carry = flag(params, 'carry');
  const groups: [number, number[]][] = [];
  for (let a = aMin; a <= aMax; a++) {
    const seconds: number[] = [];
    for (let b = bMin; b <= bMax; b++) {
      const result = op.apply(a, b);
      if (result >= low && result <= high && (!carry || op.carries!(a, b))) seconds.push(b);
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
    {
      key: 'method',
      label: '针对哪种算法提示错误',
      kind: 'choice',
      options: options(['plain', '直接算'], ['make-ten', '凑十法（拆第二个数）'], ['swap', '交换位置再凑十']),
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
  ],
  check(params) {
    const op = str(params, 'op');
    const [aMin, aMax] = range(params, 'a');
    const [bMin, bMax] = range(params, 'b');
    const [low] = range(params, 'result');
    const visual = str(params, 'visual');
    if (flag(params, 'carry') && !OPERATIONS[op]!.carries) return '乘法没有进位、退位的选项，请关掉';
    if (str(params, 'method') !== 'plain' && (op !== '+' || aMin < 1 || bMin < 1 || aMax > 9 || bMax > 9 || low < 11)) {
      return '凑十法只用于一位数相加：两个数填 1 到 9，得数最小填 11 或更大';
    }
    if (visual !== 'none' && op !== '+') return '配图只支持加法';
    if (visual === 'dots' && (aMin < 1 || bMin < 1 || aMax > 30 || bMax > 30)) return '配圆点图时，两个数要在 1 到 30 之间';
    if (visual === 'ten-frame' && (aMax > 10 || bMax > 10)) return '配十格图时，两个数都不能超过 10';
    return candidates(params).length ? null : '这些范围里一道题也出不了，请放宽数的范围或得数的范围';
  },
  generate(params, random) {
    const op = OPERATIONS[str(params, 'op')]!;
    const [a, seconds] = pick(random, candidates(params));
    const b = seconds[int(random, 0, seconds.length - 1)]!;
    const method = str(params, 'method');
    const visual = str(params, 'visual');
    const pictures: Record<string, VisualSpec> = {
      dots: { type: 'dots', count: a, second: b },
      'ten-frame': { type: 'ten-frame', a, b },
    };
    return choices(random, {
      prompt: `${a} ${op.symbol} ${b} = （ ）`,
      visual: pictures[visual],
      answer: op.apply(a, b),
      wrongs: (METHODS[method] ?? op.wrongs)(a, b),
      // 凑十的题得数都过了十，补充选项也不小于 10
      ...near(random, op.apply(a, b), method === 'plain' ? op.floor : 10),
    });
  },
};
