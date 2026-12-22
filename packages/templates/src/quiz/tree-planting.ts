import { choices, near, wrong } from '../options.ts';
import { list, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { QuizTemplate } from '../types.ts';

const road = (note: string) => (length: number, gap: number) => `在一条长 ${length} 米的小路一边栽树，每隔 ${gap} 米栽一棵（${note}），一共要栽几棵？`;

/** extra：棵数比间隔数多几 */
const KINDS: Record<string, { label: string; extra: number; ask(length: number, gap: number): string; hint: string }> = {
  both: { label: '两端都栽', extra: 1, ask: road('两端都栽'), hint: '两端都栽：棵数 = 间隔数 + 1' },
  one: { label: '只栽一端', extra: 0, ask: road('只栽一端'), hint: '只栽一端：棵数 = 间隔数' },
  none: { label: '两端都不栽', extra: -1, ask: road('两端都不栽'), hint: '两端都不栽：棵数 = 间隔数 − 1' },
  loop: { label: '围成一圈', extra: 0, ask: (l, g) => `一个圆形池塘的一周长 ${l} 米，沿着一周每隔 ${g} 米栽一棵树，一共要栽几棵？`, hint: '围成一圈，头尾连在一起：棵数 = 间隔数' },
};

export const treePlanting: QuizTemplate = {
  id: 'tree-planting',
  name: '植树问题',
  description: '棵数和间隔数的关系',
  params: [
    { key: 'kinds', label: '哪几种情况', kind: 'multi', options: Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label })), default: Object.keys(KINDS) },
    { key: 'gap', label: '每隔几米', kind: 'range', min: 2, max: 50, default: [2, 10] },
    { key: 'spaces', label: '分成几段', kind: 'range', min: 3, max: 50, default: [5, 20] },
  ],
  mistakes: [{ id: 'wrong-ends', label: '两端栽不栽弄错' }],
  generate(params, random) {
    const kind = KINDS[pick(random, list(params, 'kinds'))]!;
    const [gap, spaces] = [int(random, ...range(params, 'gap')), int(random, ...range(params, 'spaces'))];
    const answer = spaces + kind.extra;
    return choices(random, {
      prompt: kind.ask(gap * spaces, gap),
      answer,
      wrongs: [spaces, spaces + 1, spaces - 1].map((n) => n !== answer && wrong(n, 'wrong-ends', kind.hint)),
      ...near(random, answer, 1),
    });
  },
};
