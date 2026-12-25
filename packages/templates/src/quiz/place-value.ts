import type { Question, Random } from '@kg/core';
import { choices, near, wrong } from '../options.ts';
import { list, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

const numbers = (params: Params, random: Random): [number, number] => [int(random, ...range(params, 'tens')), int(random, ...range(params, 'ones'))];

/** 十位和个位不同、个位不是 0 的两位数 */
function distinct(params: Params): [number, number][] {
  const [tMin, tMax] = range(params, 'tens');
  const [oMin, oMax] = range(params, 'ones');
  const found: [number, number][] = [];
  for (let t = tMin; t <= tMax; t++) for (let o = Math.max(1, oMin); o <= oMax; o++) if (t !== o) found.push([t, o]);
  return found;
}

// 加一种问法在这里加一项
const ASKS: Record<string, { label: string; make(params: Params, random: Random): Question }> = {
  compose: {
    label: '几个十和几个一合起来是几',
    make(params, random) {
      const [t, o] = numbers(params, random);
      const n = t * 10 + o;
      return choices(random, {
        prompt: o ? `${t} 个十和 ${o} 个一，合起来是（ ）` : `${t} 个十是（ ）`,
        answer: n,
        wrongs: [
          o > 0 && wrong(o * 10 + t, 'swapped-digits', `${t} 个十写在十位，${o} 个一写在个位`),
          wrong(t + o, 'ten-as-one', '1 个十是 10，不是 1'),
        ],
        ...near(random, n, 1),
      });
    },
  },
  'count-tens': {
    label: '一个数里有几个十',
    make(params, random) {
      const [t, o] = numbers(params, random);
      return choices(random, {
        prompt: `${t * 10 + o} 里面有（ ）个十和 ${o} 个一`,
        answer: t,
        wrongs: [wrong(o, 'swapped-digits', '十位上的数是几，就有几个十'), wrong(t * 10 + o, 'gave-whole', '问的是有几个“十”')],
        ...near(random, t),
      });
    },
  },
  meaning: {
    label: '每个数字表示什么',
    make(params, random) {
      const [t, o] = pick(random, distinct(params));
      const tens = random() < 0.5;
      const digit = tens ? t : o;
      const other = tens ? o : t;
      const [unit, wrongUnit] = tens ? ['十', '一'] : ['一', '十'];
      const hint = `${digit} 在${tens ? '十' : '个'}位上，表示 ${digit} 个${unit}`;
      return choices(random, {
        prompt: `${t * 10 + o} 里的“${digit}”表示（ ）`,
        answer: `${digit} 个${unit}`,
        wrongs: [
          wrong(`${digit} 个${wrongUnit}`, 'swapped-digits', hint),
          wrong(`${other} 个${unit}`, 'swapped-digits', hint),
          wrong(`${other} 个${wrongUnit}`, 'swapped-digits', hint),
        ],
        fill: () => `${int(random, 1, 9)} 个${unit}`,
        spare: (i) => `${i} 个${unit}`,
      });
    },
  },
  picture: {
    label: '看图数一共有多少',
    make(params, random) {
      const [t, o] = numbers(params, random);
      const n = t * 10 + o;
      return choices(random, {
        prompt: '1 竖条是 10 个，图上一共有多少个？',
        visual: { type: 'tens-and-ones', tens: t, ones: o },
        answer: n,
        wrongs: [
          wrong(t + o, 'ten-as-one', '1 竖条是 10 个，不是 1 个'),
          o > 0 && wrong(o * 10 + t, 'swapped-digits', '竖条是几个十，圆点是几个一'),
        ],
        ...near(random, n, 1),
      });
    },
  },
};

export const placeValue: QuizTemplate = {
  id: 'place-value',
  name: '数的组成',
  description: '两位数由几个十和几个一组成，每个数字表示什么',
  params: [
    { key: 'ask', label: '问什么', kind: 'multi', options: Object.entries(ASKS).map(([value, a]) => ({ value, label: a.label })), default: ['compose', 'count-tens'] },
    { key: 'tens', label: '几个十', kind: 'range', min: 1, max: 9, default: [1, 9] },
    { key: 'ones', label: '几个一', kind: 'range', min: 0, max: 9, default: [0, 9] },
  ],
  mistakes: [
    { id: 'swapped-digits', label: '十位和个位弄反' },
    { id: 'ten-as-one', label: '把 1 个十当成 1' },
    { id: 'gave-whole', label: '问几个十，答了整个数' },
  ],
  check(params) {
    if (list(params, 'ask').includes('meaning') && !distinct(params).length) return '问“每个数字表示什么”时，十位和个位要能不一样，请放宽范围';
    return null;
  },
  generate: (params, random) => ASKS[pick(random, list(params, 'ask'))]!.make(params, random),
};
