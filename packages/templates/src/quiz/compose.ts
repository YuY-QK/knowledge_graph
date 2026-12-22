import { choices, near, wrong } from '../options.ts';
import { list, options, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { QuizTemplate } from '../types.ts';

export const compose: QuizTemplate = {
  id: 'compose',
  name: '分与合',
  description: '把一个数分成两个数，或者认识十几由 1 个十和几个一组成',
  params: [
    {
      key: 'ask',
      label: '问什么',
      kind: 'multi',
      options: options(['split', '一个数分成两个数'], ['make-teen', '1 个十和几个一合起来是几'], ['ones-of-teen', '十几里面有几个一']),
      default: ['split'],
    },
    { key: 'total', label: '要分的数（分成两个数时用）', kind: 'range', min: 2, max: 100, default: [5, 10] },
    { key: 'ones', label: '几个一（认识十几时用）', kind: 'range', min: 1, max: 9, default: [1, 9] },
  ],
  mistakes: [
    { id: 'added-instead', label: '把分当成了合' },
    { id: 'forgot-ten', label: '忘了还有 1 个十' },
    { id: 'ten-as-one', label: '把 1 个十当成 1' },
    { id: 'gave-whole', label: '问几个一，答了整个数' },
  ],
  generate(params, random) {
    const ask = pick(random, list(params, 'ask'));
    if (ask === 'split') {
      const total = int(random, ...range(params, 'total'));
      const a = int(random, 1, total - 1);
      return choices(random, {
        prompt: `${total} 可以分成 ${a} 和（ ）`,
        answer: total - a,
        wrongs: [wrong(total + a, 'added-instead', `这是分，不是合：想一想 ${a} 和几合起来是 ${total}`)],
        ...near(random, total - a, 1),
      });
    }
    const ones = int(random, ...range(params, 'ones'));
    if (ask === 'make-teen') {
      return choices(random, {
        prompt: `1 个十和 ${ones} 个一，合起来是（ ）`,
        answer: 10 + ones,
        wrongs: [wrong(ones, 'forgot-ten', '别忘了还有 1 个十'), wrong(1 + ones, 'ten-as-one', '1 个十是 10，不是 1')],
        ...near(random, 10 + ones, 10),
      });
    }
    return choices(random, {
      prompt: `${10 + ones} 里面有 1 个十和几个一？`,
      answer: ones,
      wrongs: [wrong(10 + ones, 'gave-whole', '问的是几个“一”')],
      ...near(random, ones, 0),
    });
  },
};
