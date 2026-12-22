import { decimal, fixed } from '../decimal.ts';
import { choices, wrong } from '../options.ts';
import { options, range, str } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

/** 末位不是 0 的数；末位是 0 时，写成小数会少一位 */
function digits(params: Params, key: string): number[] {
  const [low, high] = range(params, key);
  return Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((n) => n % 10 !== 0);
}

export const decimalArithmetic: QuizTemplate = {
  id: 'decimal-arithmetic',
  name: '小数乘除法',
  description: '小数乘法和除法的算式，除法都能除尽',
  params: [
    { key: 'op', label: '运算', kind: 'choice', options: options(['×', '乘法'], ['÷', '除法']), default: '×' },
    { key: 'a', label: '第一个数（除法填商），先不看小数点', kind: 'range', min: 1, max: 999, default: [11, 99] },
    { key: 'aPlaces', label: '它有几位小数', kind: 'range', min: 0, max: 2, default: [1, 1] },
    { key: 'b', label: '第二个数（除法填除数），先不看小数点', kind: 'range', min: 2, max: 99, default: [2, 9] },
    { key: 'bPlaces', label: '它有几位小数', kind: 'range', min: 0, max: 2, default: [0, 0] },
  ],
  mistakes: [
    { id: 'misplaced-point', label: '小数点点错位置' },
    { id: 'forgot-shift', label: '除数和被除数的小数点没有一起移动' },
  ],
  check(params) {
    if (range(params, 'aPlaces')[0] + range(params, 'bPlaces')[0] < 1) return '两个数里至少有一个要带小数';
    return digits(params, 'a').length && digits(params, 'b').length ? null : '数的范围里要有末位不是 0 的数';
  },
  generate(params, random) {
    const [x, y] = [pick(random, digits(params, 'a')), pick(random, digits(params, 'b'))];
    const [p, q] = [int(random, ...range(params, 'aPlaces')), int(random, ...range(params, 'bPlaces'))];
    const product = x * y;
    const places = p + q;
    if (str(params, 'op') === '×') {
      const hint = `先按整数算出 ${x} × ${y} = ${product}；两个数一共有 ${places} 位小数，再从右边起数出 ${places} 位，点上小数点`;
      return choices(random, {
        prompt: `${fixed(x, p)} × ${fixed(y, q)} = （ ）`,
        answer: decimal(product, places),
        wrongs: [wrong(decimal(product, places - 1), 'misplaced-point', hint), wrong(decimal(product, places + 1), 'misplaced-point', hint)],
        fill: () => decimal(Math.max(1, product + pick(random, [-2, -1, 1, 2]) * pick(random, [1, 10])), places),
        spare: (i) => decimal(product + i, places),
      });
    }
    const divisor = fixed(y, q);
    const [mistake, shift, hint] = q
      ? ['forgot-shift', q, `除数 ${divisor} 变成 ${y}，小数点向右移了 ${q} 位；被除数的小数点也要向右移 ${q} 位`]
      : ['misplaced-point', 1, '商的小数点要和被除数的小数点对齐'];
    return choices(random, {
      prompt: `${decimal(product, places)} ÷ ${divisor} = （ ）`,
      answer: decimal(x, p),
      wrongs: [wrong(decimal(x, p + (shift as number)), mistake as string, hint as string), wrong(decimal(x, p - (shift as number)), mistake as string, hint as string)],
      fill: () => decimal(Math.max(1, x + pick(random, [-2, -1, 1, 2])), p),
      spare: (i) => decimal(x + i, p),
    });
  },
};
