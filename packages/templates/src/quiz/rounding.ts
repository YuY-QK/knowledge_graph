import type { Random } from '@kg/core';
import { decimal, fixed, roundDiv } from '../decimal.ts';
import { choices, wrong } from '../options.ts';
import { list, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { QuizTemplate } from '../types.ts';

/** 要取近似数的算式，准确值是 n / d */
interface Exact {
  text: string;
  n: number;
  d: number;
}

// 加一种来源在这里加一项；准确值都要比要求的位数更长，才需要取近似数
const SOURCES: Record<string, { label: string; make(random: Random, keep: number): Exact }> = {
  number: {
    label: '直接给一个小数',
    make(random, keep) {
      const places = keep + int(random, 1, 2);
      const n = int(random, 0, 10 ** places - 1) * 10 + int(random, 1, 9);
      return { text: fixed(n, places), n, d: 10 ** places };
    },
  },
  product: {
    label: '小数乘法的积',
    make(random, keep) {
      // 第一个数末位是 1、3、7、9，积的末位就不会是 0
      const x = int(random, 1, 9) * 10 + pick(random, [1, 3, 7, 9]);
      const y = int(random, 0, 9) * 10 + int(random, 1, 9);
      const p = int(random, 1, 2);
      const q = Math.max(1, keep + 1 - p);
      return { text: `${fixed(x, p)} × ${fixed(y, q)} 的积`, n: x * y, d: 10 ** (p + q) };
    },
  },
  quotient: {
    label: '除不尽的商',
    make(random) {
      const d = pick(random, [3, 7, 9, 11, 13]);
      const n = d * int(random, 0, 8) + int(random, 1, d - 1);
      return { text: `${n} ÷ ${d} 的商`, n, d };
    },
  },
};

const KEEP = ['保留整数', '保留一位小数', '保留两位小数', '保留三位小数'];

export const rounding: QuizTemplate = {
  id: 'rounding',
  name: '近似数',
  description: '用四舍五入法保留几位小数',
  params: [
    { key: 'source', label: '给什么数', kind: 'multi', options: Object.entries(SOURCES).map(([value, s]) => ({ value, label: s.label })), default: ['number'] },
    { key: 'keep', label: '保留几位小数（0 是保留整数）', kind: 'range', min: 0, max: 3, default: [1, 2] },
  ],
  mistakes: [
    { id: 'forgot-to-round-up', label: '该进 1 没有进' },
    { id: 'rounded-up-wrongly', label: '不该进 1 却进了' },
    { id: 'wrong-place', label: '保留的位数不对' },
    { id: 'dropped-zero', label: '去掉了末尾的 0' },
  ],
  generate(params, random) {
    const keep = int(random, ...range(params, 'keep'));
    const { text, n, d } = SOURCES[pick(random, list(params, 'source'))]!.make(random, keep);
    /** 保留 p 位小数后的数字，不含小数点 */
    const at = (p: number) => roundDiv(n * 10 ** p, d);
    const answer = at(keep);
    const cut = Math.floor((n * 10 ** keep) / d);
    const next = Math.floor((n * 10 ** (keep + 1)) / d) % 10;
    const look = `看小数点后第 ${keep + 1} 位，是 ${next}`;
    return choices(random, {
      prompt: `${text}，${KEEP[keep]}约是（ ）`,
      answer: fixed(answer, keep),
      exactForm: true,
      wrongs: [
        keep > 0 && answer % 10 === 0 && wrong(decimal(answer, keep), 'dropped-zero', `要${KEEP[keep]}，末尾的 0 不能去掉`),
        answer > cut
          ? wrong(fixed(cut, keep), 'forgot-to-round-up', `${look}，满 5 要向前一位进 1`)
          : wrong(fixed(cut + 1, keep), 'rounded-up-wrongly', `${look}，不满 5，直接舍去`),
        keep > 0 && wrong(fixed(at(keep - 1), keep - 1), 'wrong-place', `题目要求${KEEP[keep]}`),
        wrong(fixed(at(keep + 1), keep + 1), 'wrong-place', `题目要求${KEEP[keep]}`),
      ],
      fill: () => fixed(Math.max(0, answer + pick(random, [-2, -1, 1, 2])), keep),
      spare: (i) => fixed(answer + i, keep),
    });
  },
};
