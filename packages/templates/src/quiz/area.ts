import type { VisualSpec } from '@kg/core';
import { decimal } from '../decimal.ts';
import { choices, wrong, type Wrong } from '../options.ts';
import { list, options, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

/** 底、高，以及梯形的上底或组合图形里三角形的高 */
interface Size {
  base: number;
  height: number;
  top: number;
}

interface Kind {
  name: string;
  /** 面积的 2 倍，免得出现半个 */
  double(size: Size): number;
  describe(size: Size): string;
  /** 面积算错的常见结果，也用 2 倍表示 */
  wrongs(size: Size): (Wrong | false)[];
  /** 能不能由面积反过来求高 */
  reversible: boolean;
}

const half = (double: number): string => decimal(double * 5, 1);
const HALF = '是一样底、一样高的平行四边形的一半，别忘了除以 2';

// 加一种图形在这里加一项
const KINDS: Record<string, Kind> = {
  parallelogram: {
    name: '平行四边形',
    double: ({ base, height }) => 2 * base * height,
    describe: ({ base }) => `底是 ${base} 厘米`,
    wrongs: ({ base, height }) => [
      wrong(half(base * height), 'extra-half', '平行四边形的面积 = 底 × 高，不用除以 2'),
      wrong(2 * (base + height), 'added-sides', '求面积用底 × 高，不是把边长加起来'),
    ],
    reversible: true,
  },
  triangle: {
    name: '三角形',
    double: ({ base, height }) => base * height,
    describe: ({ base }) => `底是 ${base} 厘米`,
    wrongs: ({ base, height }) => [wrong(base * height, 'forgot-half', `三角形${HALF}`), wrong(base + height, 'added-sides', '求面积用底 × 高 ÷ 2')],
    reversible: true,
  },
  trapezoid: {
    name: '梯形',
    double: ({ base, height, top }) => (base + top) * height,
    describe: ({ base, top }) => `上底是 ${top} 厘米，下底是 ${base} 厘米`,
    wrongs: ({ base, height, top }) => [
      wrong((base + top) * height, 'forgot-half', '梯形的面积 =（上底 + 下底）× 高 ÷ 2，别忘了除以 2'),
      wrong(half(base * height), 'missed-part', '上底和下底要先加起来'),
    ],
    reversible: true,
  },
  composite: {
    name: '组合图形',
    double: ({ base, height, top }) => 2 * base * height + base * top,
    describe: () => '',
    wrongs: ({ base, height, top }) => [
      wrong(base * (height + top), 'forgot-half', '上面的三角形，面积要除以 2'),
      wrong(base * height, 'missed-part', '这只是长方形的面积，还要加上三角形的'),
    ],
    reversible: false,
  },
};

/** 梯形的上底比下底短；组合图形的三角形高不超过长方形 */
const size = (params: Params, random: () => number): Size => {
  const base = int(random, ...range(params, 'base'));
  const height = int(random, ...range(params, 'height'));
  return { base, height, top: int(random, 1, base - 1) };
};

/** 能搭配起来的图形和问法 */
const combinations = (params: Params) =>
  list(params, 'shapes').flatMap((shape) => list(params, 'ask').flatMap((ask) => (ask === 'height' && !KINDS[shape]!.reversible ? [] : [{ shape, ask }])));

export const area: QuizTemplate = {
  id: 'area',
  name: '多边形的面积',
  description: '平行四边形、三角形、梯形和组合图形的面积',
  params: [
    { key: 'shapes', label: '哪些图形', kind: 'multi', options: Object.entries(KINDS).map(([value, k]) => ({ value, label: k.name })), default: ['parallelogram'] },
    { key: 'ask', label: '问什么', kind: 'multi', options: options(['area', '求面积'], ['height', '知道面积，求高']), default: ['area'] },
    { key: 'base', label: '底（厘米）', kind: 'range', min: 2, max: 50, default: [3, 12] },
    { key: 'height', label: '高（厘米）', kind: 'range', min: 2, max: 50, default: [2, 10] },
  ],
  mistakes: [
    { id: 'forgot-half', label: '忘了除以 2' },
    { id: 'extra-half', label: '多除了 2' },
    { id: 'added-sides', label: '把边长加起来了' },
    { id: 'missed-part', label: '漏算了一部分' },
    { id: 'forgot-double', label: '反过来求高时忘了先乘 2' },
  ],
  check: (params) => (combinations(params).length ? null : '组合图形只能求面积，请把“求面积”也选上'),
  generate(params, random) {
    const { shape, ask } = pick(random, combinations(params));
    const kind = KINDS[shape]!;
    const it = size(params, random);
    const double = kind.double(it);
    if (ask === 'height') {
      const doubled = shape !== 'parallelogram';
      return choices(random, {
        prompt: `${kind.name}的面积是 ${half(double)} 平方厘米，${kind.describe(it)}，高是（ ）厘米`,
        answer: it.height,
        wrongs: [
          doubled ? wrong(half(it.height), 'forgot-double', '求面积时除以了 2，反过来要先把面积乘 2') : wrong(2 * it.height, 'extra-half', '平行四边形的高 = 面积 ÷ 底'),
        ],
        fill: () => Math.max(1, it.height + pick(random, [-2, -1, 1, 2])),
        spare: (i) => it.height + i,
      });
    }
    const visual: VisualSpec = { type: 'plane-shape', shape, base: it.base, height: it.height, ...(['trapezoid', 'composite'].includes(shape) && { top: it.top }), measured: true };
    return choices(random, {
      prompt: shape === 'composite' ? '图形由一个长方形和一个三角形组成，面积是（ ）平方厘米' : `${kind.name}的${kind.describe(it)}，高是 ${it.height} 厘米，面积是（ ）平方厘米`,
      visual,
      answer: half(double),
      wrongs: kind.wrongs(it),
      fill: () => half(Math.max(1, double + 2 * pick(random, [-3, -2, -1, 1, 2, 3]))),
      spare: (i) => half(double + 2 * i),
    });
  },
};
