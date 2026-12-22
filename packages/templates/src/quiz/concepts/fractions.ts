import type { Question, Random } from '@kg/core';
import { raw, valueKey } from '../../fraction.ts';
import { choices, near, wrong } from '../../options.ts';
import { range } from '../../params.ts';
import { int } from '../../random.ts';
import type { Params } from '../../types.ts';
import type { Concept } from './types.ts';

const denominator = (params: Params, random: Random) => int(random, ...range(params, 'denominator'));
/** 分数单位这类题用的分数，分子可以比分母大一点 */
const anyFraction = (params: Params, random: Random): [number, number] => {
  const n = denominator(params, random);
  return [int(random, 2, n + 2), n];
};

/** 下面哪个是真（假）分数 */
function properOrNot(improper: boolean) {
  return (params: Params, random: Random): Question => {
    const make = (wantImproper: boolean) => {
      const n = denominator(params, random);
      return wantImproper ? raw(int(random, n, n + 6), n) : raw(int(random, 1, n - 1), n);
    };
    const hint = improper ? '分子比分母小，是真分数' : '分子不比分母小，是假分数';
    const [low, high] = range(params, 'denominator');
    return choices(random, {
      prompt: `下面哪个是${improper ? '假' : '真'}分数？`,
      answer: make(improper),
      wrongs: [0, 1, 2].map(() => wrong(make(!improper), 'mixed-up-proper', hint)),
      fill: () => make(!improper),
      spare: (i) => {
        if (improper) {
          const all = properFractions(low, high);
          return all[i % all.length]!;
        }
        return raw(high + i, high);
      },
    });
  };
}

/** 分母在范围内的真分数，值相同的只算一个；够用就停 */
export function properFractions(low: number, high: number): string[] {
  const found = new Map<string, string>();
  for (let n = low; n <= high && found.size < 20; n++) {
    for (let k = 1; k < n; k++) found.set(valueKey(raw(k, n)), raw(k, n));
  }
  return [...found.values()];
}

export const fractionConcepts: Record<string, Concept> = {
  proper: { label: '哪个是真分数', make: properOrNot(false) },
  improper: { label: '哪个是假分数', make: properOrNot(true) },
  unit: {
    label: '分数单位是什么',
    make(params, random) {
      const [k, n] = anyFraction(params, random);
      return choices(random, {
        prompt: `${raw(k, n)} 的分数单位是（ ）`,
        answer: raw(1, n),
        wrongs: [
          wrong(raw(1, k), 'used-numerator', `分数单位看分母：把单位“1”平均分成 ${n} 份，1 份是 ${raw(1, n)}`),
          wrong(n, 'unit-not-fraction', '分数单位是一个分数'),
          wrong(raw(1, n + k)),
        ],
        fill: () => raw(1, int(random, 2, 12)),
        spare: (i) => raw(1, i + 1),
      });
    },
  },
  'unit-count': {
    label: '里面有几个分数单位',
    make(params, random) {
      const [k, n] = anyFraction(params, random);
      return choices(random, {
        prompt: `${raw(k, n)} 里面有几个 ${raw(1, n)}？`,
        answer: k,
        wrongs: [wrong(n, 'used-denominator', '看分子：分子是几，就有几个分数单位')],
        ...near(random, k, 1),
      });
    },
  },
  'part-of-whole': {
    label: '每份是整体的几分之几',
    make(params, random) {
      const parts = int(random, ...range(params, 'parts'));
      const each = int(random, ...range(params, 'each'));
      const total = parts * each;
      return choices(random, {
        prompt: `把 ${total} 个苹果平均分成 ${parts} 份，每份是这些苹果的几分之几？`,
        answer: raw(1, parts),
        wrongs: [
          wrong(raw(1, total), 'wrong-whole', `单位“1”是这 ${total} 个苹果整体，平均分成 ${parts} 份`),
          wrong(each, 'gave-count', '问的是几分之几，不是几个'),
          each !== parts && wrong(raw(parts, total)),
        ],
        fill: () => raw(1, int(random, 2, 9)),
        spare: (i) => raw(1, i + 1),
      });
    },
  },
};
