import { choices, near, wrong } from '../options.ts';
import { options, range, str } from '../params.ts';
import { int } from '../random.ts';
import type { QuizTemplate } from '../types.ts';

// 加一种情景在这里加一项
const SCENES: Record<string, { label: string; ask: (total: number, people: number) => string; who: string }> = {
  peach: { label: '桃分给小猴', ask: (t, c) => `${t} 个桃，平均分给 ${c} 只小猴，每只分几个？`, who: '每只' },
  candy: { label: '糖分给小朋友', ask: (t, c) => `${t} 块糖，平均分给 ${c} 个小朋友，每人分几块？`, who: '每人' },
  book: { label: '本子分给同学', ask: (t, c) => `${t} 个本子，平均分给 ${c} 个同学，每人分几个？`, who: '每人' },
};

export const equalSharing: QuizTemplate = {
  id: 'equal-sharing',
  name: '平均分应用题',
  description: '把一些东西平均分，求每份是多少',
  params: [
    { key: 'each', label: '每份个数范围', kind: 'range', min: 1, max: 20, default: [2, 6] },
    { key: 'people', label: '份数范围', kind: 'range', min: 2, max: 20, default: [2, 5] },
    { key: 'scene', label: '情景', kind: 'choice', options: Object.entries(SCENES).map(([value, s]) => ({ value, label: s.label })), default: 'peach' },
  ],
  mistakes: [
    { id: 'subtracted', label: '用减法算平均分' },
    { id: 'gave-shares', label: '把份数当成了答案' },
  ],
  generate(params, random) {
    const each = int(random, ...range(params, 'each'));
    const people = int(random, ...range(params, 'people'));
    const total = each * people;
    const scene = SCENES[str(params, 'scene')]!;
    return choices(random, {
      prompt: scene.ask(total, people),
      answer: each,
      wrongs: [
        wrong(total - people, 'subtracted', `平均分用除法：${total} ÷ ${people}`),
        wrong(people, 'gave-shares', `问的是${scene.who}分几个`),
      ],
      ...near(random, each, 1),
    });
  },
};
