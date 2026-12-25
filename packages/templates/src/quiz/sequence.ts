import type { Question, Random } from '@kg/core';
import { choices, near, wrong } from '../options.ts';
import { list, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

const BLANK = '（ ）';
const show = (items: (number | string)[], blank: number, join: string) => items.map((item, i) => (i === blank ? BLANK : item)).join(join);

/** 一列数，空出其中一个；jump 是和前一个数差多少 */
function numbers(random: Random, items: number[], blank: number, hint: string): Question {
  const answer = items[blank]!;
  const before = items[blank - 1]!;
  const jump = answer - before;
  return choices(random, {
    prompt: `找规律填数：${show(items, blank, '、')}`,
    answer,
    wrongs: [
      wrong(before + Math.sign(jump), 'just-next', hint),
      wrong(before - jump, 'wrong-way', '看看这些数是越来越大，还是越来越小'),
      wrong(answer + jump, 'skipped', '跳过了一个数'),
    ],
    ...near(random, answer),
  });
}

/** 每次多（少）同样多，空可以在中间 */
const steady = (sign: 1 | -1) => (params: Params, random: Random) => {
  const step = int(random, ...range(params, 'step'));
  const low = int(random, ...range(params, 'start'));
  const up = Array.from({ length: 5 }, (_, i) => low + i * step);
  return numbers(random, sign > 0 ? up : up.reverse(), int(random, 2, 4), `每次${sign > 0 ? '多' : '少'} ${step}`);
};

const SYMBOLS = ['○', '△', '□', '☆'];
/** 一组图形怎么排，数字相同的是同一种 */
const UNITS = [[0, 1], [0, 0, 1], [0, 1, 1], [0, 1, 2]];

// 加一种规律在这里加一项
const KINDS: Record<string, { label: string; make(params: Params, random: Random): Question }> = {
  up: { label: '每次多同样多', make: steady(1) },
  down: { label: '每次少同样多', make: steady(-1) },
  growing: {
    label: '每次多的越来越多',
    make(params, random) {
      const step = int(random, ...range(params, 'step'));
      const items = [int(random, ...range(params, 'start'))];
      for (let i = 0; i < 4; i++) items.push(items[i]! + step + i);
      return numbers(random, items, 4, `先多 ${step}，再多 ${step + 1}，每次多的都再加 1`);
    },
  },
  times: {
    label: '每次乘同一个数',
    make(_, random) {
      const [first, by] = [int(random, 1, 5), int(random, 2, 5)];
      return numbers(random, Array.from({ length: 5 }, (_unused, i) => first * by ** i), 4, `每次都乘 ${by}`);
    },
  },
  shapes: {
    label: '图形一组一组重复',
    make(_, random) {
      const unit = pick(random, UNITS);
      const start = int(random, 0, 3);
      const items = Array.from({ length: int(random, 7, 9) }, (_unused, i) => SYMBOLS[(unit[i % unit.length]! + start) % 4]!);
      const answer = items.at(-1)!;
      return choices(random, {
        prompt: `接着画，下一个是什么？\n${show(items, items.length - 1, ' ')}`,
        answer,
        wrongs: SYMBOLS.filter((symbol) => symbol !== answer).map((symbol) => wrong(symbol, 'wrong-group', `每 ${unit.length} 个是一组，一组一组地看`)),
        fill: () => SYMBOLS[0]!,
        spare: () => SYMBOLS[0]!,
      });
    },
  },
};

export const sequence: QuizTemplate = {
  id: 'sequence',
  name: '找规律',
  description: '数或图形按规律排下去，下一个是什么',
  params: [
    { key: 'kinds', label: '哪几种规律', kind: 'multi', options: Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label })), default: ['up', 'down'] },
    { key: 'start', label: '最小的数', kind: 'range', min: 0, max: 1000, default: [1, 10] },
    { key: 'step', label: '每次多（少）几', kind: 'range', min: 1, max: 100, default: [2, 5] },
  ],
  mistakes: [
    { id: 'just-next', label: '只按顺序往下数 1' },
    { id: 'wrong-way', label: '变大和变小弄反' },
    { id: 'skipped', label: '跳过了一个数' },
    { id: 'wrong-group', label: '没看出几个是一组' },
  ],
  generate: (params, random) => KINDS[pick(random, list(params, 'kinds'))]!.make(params, random),
};
