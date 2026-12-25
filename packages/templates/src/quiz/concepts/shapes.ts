import { choices, near, wrong, type Wrong } from '../../options.ts';
import { int, pick } from '../../random.ts';
import type { Concept } from './types.ts';

const solid = (value: string, flat: string) => wrong(value, 'solid-not-flat', `${value}是立体的，${flat}是平平的一个面`);
const other = (value: string, hint: string) => wrong(value, 'wrong-shape', hint);

// 正方形是特殊的长方形，长方形又是特殊的平行四边形，这几个不能互相当错误选项
const SHAPES: Record<string, { name: string; base: number; height: number; wrongs: Wrong[] }> = {
  rectangle: {
    name: '长方形',
    base: 9,
    height: 5,
    wrongs: [other('正方形', '正方形的四条边一样长，这个图形不是'), solid('长方体', '长方形'), other('三角形', '三角形只有 3 条边')],
  },
  square: { name: '正方形', base: 6, height: 6, wrongs: [solid('正方体', '正方形'), other('三角形', '三角形只有 3 条边'), other('圆', '圆没有直直的边')] },
  triangle: {
    name: '三角形',
    base: 8,
    height: 6,
    wrongs: [other('长方形', '数一数有几条边：长方形有 4 条'), other('平行四边形', '数一数有几条边：平行四边形有 4 条'), other('圆', '圆没有直直的边')],
  },
  circle: { name: '圆', base: 6, height: 6, wrongs: [solid('球', '圆'), other('正方形', '圆是弯弯的，没有直直的边'), other('三角形', '圆是弯弯的，没有直直的边')] },
  parallelogram: {
    name: '平行四边形',
    base: 9,
    height: 6,
    wrongs: [other('长方形', '长方形的角都是方方正正的，这个图形是斜的'), other('三角形', '三角形只有 3 条边'), other('圆', '圆没有直直的边')],
  },
};

const COUNTED = { triangle: '三角形', circle: '圆', rectangle: '长方形' };

export const shapeConcepts: Record<string, Concept> = {
  'shape-name': {
    label: '这是什么图形',
    make(_, random) {
      const shape = pick(random, Object.keys(SHAPES));
      const { name, base, height, wrongs } = SHAPES[shape]!;
      return choices(random, { prompt: '这是什么图形？', visual: { type: 'plane-shape', shape, base, height }, answer: name, wrongs, fill: () => name, spare: () => name });
    },
  },
  'shape-count': {
    label: '数一数有几个这种图形',
    make(_, random) {
      const counts = { triangle: int(random, 1, 5), circle: int(random, 1, 5), rectangle: int(random, 1, 5) };
      const shape = pick(random, Object.keys(counts) as (keyof typeof counts)[]);
      const total = counts.triangle + counts.circle + counts.rectangle;
      return choices(random, {
        prompt: `图上有几个${COUNTED[shape]}？`,
        visual: { type: 'shape-set', ...counts },
        answer: counts[shape],
        wrongs: [wrong(total, 'counted-all', `只数${COUNTED[shape]}，别的图形不算`)],
        ...near(random, counts[shape]),
      });
    },
  },
};
