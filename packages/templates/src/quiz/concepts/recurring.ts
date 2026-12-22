import type { Random } from '@kg/core';
import { choices, wrong } from '../../options.ts';
import { int, pick } from '../../random.ts';
import type { Concept } from './types.ts';

/** 循环节和它前面不循环的数字，都不含 0 */
function cycle(random: Random) {
  const length = int(random, 1, 3);
  // 0.999…… 就等于 1，只有一位时不用 9
  const digits = [int(random, 1, length === 1 ? 8 : 9)];
  // 相邻的数字不同，循环节就不会更短
  while (digits.length < length) digits.push(pick(random, [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !digits.includes(d))));
  const period = digits.join('');
  // 前面的数字不能和循环节的最后一位相同，否则循环要从它算起
  const lead = random() < 0.5 ? '' : String(pick(random, [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => d !== digits.at(-1))));
  const shown = `${int(random, 0, 9)}.${lead}${period.repeat(length === 1 ? 3 : 2)}`;
  return { period, lead, shown };
}

export const recurringConcepts: Record<string, Concept> = {
  'recurring-which': {
    label: '哪个是循环小数',
    make(_, random) {
      const { shown } = cycle(random);
      const finite = () => `${int(random, 0, 9)}.${int(random, 100, 999) * 10 + int(random, 1, 9)}`;
      return choices(random, {
        prompt: '下面哪个是循环小数？',
        answer: `${shown}……`,
        wrongs: [
          wrong(shown, 'finite', '它的小数部分到这里就结束了，是有限小数'),
          wrong('3.1415926……', 'no-cycle', '它的位数无限，但没有依次不断重复出现的数字'),
        ],
        fill: finite,
        spare: (i) => `${i}.25`,
      });
    },
  },
  'recurring-period': {
    label: '循环节是什么',
    make(_, random) {
      const { period, lead, shown } = cycle(random);
      const turned = period.slice(1) + period[0]!;
      return choices(random, {
        prompt: `${shown}…… 的循环节是（ ）`,
        answer: period,
        wrongs: [
          wrong(period + period, 'cycle-too-long', '循环节只写重复的那一段，写一次就够了'),
          lead !== '' && wrong(lead + period, 'cycle-start', `${lead} 只出现了一次，不在循环节里`),
          turned !== period && wrong(turned, 'cycle-start', '循环节从第一次出现的那个数字写起'),
          period.length > 1 && wrong(period[0]!, 'cycle-too-short', '看看是哪几个数字一起重复'),
        ],
        fill: () => int(random, 1, 99),
        spare: (i) => i,
      });
    },
  },
};
