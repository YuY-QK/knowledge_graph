import type { Question, Random } from '@kg/core';
import { choices, near, wrong } from '../options.ts';
import { list, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

/** 多少角写成几元几角 */
const amount = (jiao: number): string => {
  const [yuan, rest] = [Math.floor(jiao / 10), jiao % 10];
  return [yuan && `${yuan} 元`, rest && `${rest} 角`].filter(Boolean).join(' ');
};

// 加一种问法在这里加一项
const ASKS: Record<string, { label: string; make(params: Params, random: Random): Question }> = {
  'to-jiao': {
    label: '几元是几角',
    make(params, random) {
      const yuan = int(random, ...range(params, 'yuan'));
      return choices(random, {
        prompt: `${yuan} 元 = （ ）角`,
        answer: yuan * 10,
        wrongs: [wrong(yuan, 'same-number', '1 元 = 10 角'), wrong(yuan * 100, 'wrong-rate', '1 元是 10 角，不是 100 角')],
        ...near(random, yuan * 10, 1),
      });
    },
  },
  'to-yuan': {
    label: '几角是几元',
    make(params, random) {
      const yuan = int(random, ...range(params, 'yuan'));
      return choices(random, {
        prompt: `${yuan * 10} 角 = （ ）元`,
        answer: yuan,
        wrongs: [wrong(yuan * 10, 'same-number', '10 角才是 1 元')],
        ...near(random, yuan, 0),
      });
    },
  },
  join: {
    label: '几元几角是多少角',
    make(params, random) {
      const [yuan, jiao] = [int(random, ...range(params, 'yuan')), int(random, 1, 9)];
      return choices(random, {
        prompt: `${yuan} 元 ${jiao} 角 = （ ）角`,
        answer: yuan * 10 + jiao,
        wrongs: [
          wrong(yuan + jiao, 'same-number', `${yuan} 元是 ${yuan * 10} 角，要先换成角`),
          wrong(yuan * 10, 'dropped-part', `别忘了还有 ${jiao} 角`),
        ],
        ...near(random, yuan * 10 + jiao, 1),
      });
    },
  },
  split: {
    label: '多少角是几元几角',
    make(params, random) {
      const [yuan, jiao] = [int(random, ...range(params, 'yuan')), int(random, 1, 9)];
      const total = yuan * 10 + jiao;
      return choices(random, {
        prompt: `${total} 角 = （ ）`,
        answer: amount(total),
        wrongs: [wrong(`${total} 元`, 'same-number', '10 角才是 1 元'), wrong(`${jiao} 元 ${yuan} 角`, 'swapped', `${yuan * 10} 角是 ${yuan} 元，还剩 ${jiao} 角`)],
        fill: () => amount(total + pick(random, [-1, 1, 10])),
        spare: (i) => amount(total + i),
      });
    },
  },
  picture: {
    label: '看图数钱',
    make(_, random) {
      const [yuan10, yuan5, yuan1, jiao5, jiao1] = [int(random, 0, 1), int(random, 0, 1), int(random, 1, 3), int(random, 0, 1), int(random, 0, 3)] as const;
      const total = yuan10 * 100 + yuan5 * 50 + yuan1 * 10 + jiao5 * 5 + jiao1;
      const pieces = yuan10 + yuan5 + yuan1 + jiao5 + jiao1;
      return choices(random, {
        prompt: '图上一共有多少钱？',
        visual: { type: 'money', yuan10, yuan5, yuan1, jiao5, jiao1 },
        answer: amount(total),
        wrongs: [wrong(`${pieces} 元`, 'counted-pieces', '不是数有几个，要看每个上面写的是多少钱')],
        fill: () => amount(Math.max(1, total + pick(random, [-10, -1, 1, 5, 10, 50]))),
        spare: (i) => amount(total + i),
      });
    },
  },
};

export const money: QuizTemplate = {
  id: 'money',
  name: '认识人民币',
  description: '元和角的换算，看图数一共有多少钱',
  params: [
    { key: 'ask', label: '问什么', kind: 'multi', options: Object.entries(ASKS).map(([value, a]) => ({ value, label: a.label })), default: ['to-jiao', 'join'] },
    { key: 'yuan', label: '几元', kind: 'range', min: 1, max: 20, default: [1, 9] },
  ],
  mistakes: [
    { id: 'same-number', label: '没有换算单位' },
    { id: 'wrong-rate', label: '记错 1 元等于几角' },
    { id: 'dropped-part', label: '漏了几角' },
    { id: 'swapped', label: '元和角写反' },
    { id: 'counted-pieces', label: '数了张数，没看面值' },
  ],
  generate: (params, random) => ASKS[pick(random, list(params, 'ask'))]!.make(params, random),
};
