import { choices, near } from '../options.ts';
import { range } from '../params.ts';
import { int } from '../random.ts';
import type { QuizTemplate } from '../types.ts';

export const countObjects: QuizTemplate = {
  id: 'count-objects',
  name: '看图数数',
  description: '看圆点图，数一数有几个',
  params: [{ key: 'count', label: '圆点个数范围', kind: 'range', min: 1, max: 30, default: [2, 10] }],
  mistakes: [],
  generate(params, random) {
    const n = int(random, ...range(params, 'count'));
    return choices(random, {
      prompt: '数一数，一共有几个圆点？',
      visual: { type: 'dots', count: n },
      answer: n,
      wrongs: [],
      ...near(random, n, 1),
    });
  },
};
