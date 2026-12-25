import { raw } from '../fraction.ts';
import { choices, wrong } from '../options.ts';
import { range } from '../params.ts';
import { int } from '../random.ts';
import type { QuizTemplate } from '../types.ts';

export const fractionPicture: QuizTemplate = {
  id: 'fraction-picture',
  name: '看图写分数',
  description: '看圆形分数图，写出涂色部分是几分之几',
  params: [{ key: 'parts', label: '平均分成的份数范围', kind: 'range', min: 2, max: 12, default: [3, 8] }],
  mistakes: [
    { id: 'swapped', label: '分子分母写反' },
    { id: 'unshaded-as-denominator', label: '分母写成了没涂色的份数' },
    { id: 'counted-unshaded', label: '数成了没涂色的部分' },
  ],
  generate(params, random) {
    const n = int(random, ...range(params, 'parts'));
    const k = int(random, 1, n - 1);
    return choices(random, {
      prompt: '涂色部分是整个圆的几分之几？',
      visual: { type: 'fraction-circle', parts: n, shaded: k },
      answer: raw(k, n),
      wrongs: [
        wrong(raw(n, k), 'swapped', '分母写平均分成的份数，在横线下面'),
        n - k !== k && wrong(raw(k, n - k), 'unshaded-as-denominator', '分母要看一共平均分成几份，不是没涂色的份数'),
        wrong(raw(n - k, n), 'counted-unshaded', '这是没涂色的部分'),
      ],
      fill: () => raw(int(random, 1, n - 1), n + int(random, 1, 2)),
      spare: (i) => raw(i, n),
    });
  },
};
