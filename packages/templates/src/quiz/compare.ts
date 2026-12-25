import type { Question, Random } from '@kg/core';
import { choices, near, wrong } from '../options.ts';
import { list, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

/** 范围里 4 个不同的数；十位个位对调的数最容易看错，尽量放进去 */
function fourNumbers(params: Params, random: Random): number[] {
  const [low, high] = range(params, 'number');
  const first = int(random, low, high);
  const found = new Set([first]);
  const swapped = Number([...String(first)].reverse().join(''));
  if (swapped >= low && swapped <= high) found.add(swapped);
  for (let i = 0; found.size < 4 && i < 20; i++) found.add(int(random, low, high));
  for (let n = low; found.size < 4; n++) found.add(n);
  return [...found];
}

const extreme = (word: '大' | '小') => (params: Params, random: Random): Question => {
  const numbers = fourNumbers(params, random);
  const answer = word === '大' ? Math.max(...numbers) : Math.min(...numbers);
  const others = numbers.filter((n) => n !== answer);
  const hint = range(params, 'number')[1] <= 99 ? `先看十位，十位上的数${word}，这个数就${word}；十位一样，再看个位` : '位数多的数大；位数一样，从最高位比起';
  return choices(random, {
    prompt: `下面哪个数最${word}？`,
    answer,
    wrongs: others.map((n) => wrong(n, 'wrong-order', hint)),
    fill: () => others[0]!,
    spare: () => others[0]!,
  });
};

const neighbour = (step: 1 | -1) => (params: Params, random: Random): Question => {
  const n = Math.max(1, int(random, ...range(params, 'number')));
  const word = step > 0 ? '大' : '小';
  return choices(random, {
    prompt: `比 ${n} ${word} 1 的数是（ ）`,
    answer: n + step,
    wrongs: [
      wrong(n - step, 'wrong-way', `要找的是比 ${n} ${word}的数`),
      wrong(n + step * 10, 'changed-tens', `${word} 1，不是${word} 10`),
    ],
    ...near(random, n + step),
  });
};

// 加一种问法在这里加一项
const ASKS: Record<string, { label: string; make(params: Params, random: Random): Question }> = {
  largest: { label: '哪个数最大', make: extreme('大') },
  smallest: { label: '哪个数最小', make: extreme('小') },
  next: { label: '比它大 1 的数', make: neighbour(1) },
  previous: { label: '比它小 1 的数', make: neighbour(-1) },
};

export const compare: QuizTemplate = {
  id: 'compare',
  name: '比大小和数的顺序',
  description: '从几个数里找最大、最小的，或者写出相邻的数',
  params: [
    { key: 'ask', label: '问什么', kind: 'multi', options: Object.entries(ASKS).map(([value, a]) => ({ value, label: a.label })), default: ['largest', 'smallest'] },
    { key: 'number', label: '数的范围', kind: 'range', min: 0, max: 10000, default: [11, 99] },
  ],
  mistakes: [
    { id: 'wrong-order', label: '没有从最高位比起' },
    { id: 'wrong-way', label: '大 1 和小 1 弄反' },
    { id: 'changed-tens', label: '改了十位而不是个位' },
  ],
  check(params) {
    const [low, high] = range(params, 'number');
    return high - low >= 3 ? null : '“数的范围”里至少要有 4 个数';
  },
  generate: (params, random) => ASKS[pick(random, list(params, 'ask'))]!.make(params, random),
};
