import { choices, near, wrong } from '../options.ts';
import { list, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { QuizTemplate } from '../types.ts';

/** 大数 = 剩下的 + 小数；每种情景已知其中两个，求第三个 */
interface Kind {
  label: string;
  /** sum：求大数，用加法；rest：求剩下的，用减法 */
  find: 'sum' | 'rest';
  ask(big: number, small: number, rest: number): string;
  hint: string;
}

// 加一种情景在这里加一项
const KINDS: Record<string, Kind> = {
  total: { label: '一共有多少', find: 'sum', ask: (_, s, r) => `停车场有 ${r} 辆车，又开来 ${s} 辆，现在有几辆车？`, hint: '又开来，车变多了，用加法' },
  left: { label: '还剩多少', find: 'rest', ask: (b, s) => `有 ${b} 个苹果，吃了 ${s} 个，还剩几个？`, hint: '吃掉了，苹果变少了，用减法' },
  before: { label: '原来有多少', find: 'sum', ask: (_, s, r) => `一本书看了 ${s} 页，还剩 ${r} 页，这本书一共有几页？`, hint: '看了的和剩下的合起来，用加法' },
  diff: { label: '相差多少', find: 'rest', ask: (b, s) => `小明有 ${b} 张贴纸，小红有 ${s} 张，小明比小红多几张？`, hint: '求多几张，用大数减小数' },
  more: { label: '比它多几', find: 'sum', ask: (_, s, r) => `小明有 ${r} 张贴纸，小红比小明多 ${s} 张，小红有几张？`, hint: '小红的多，用加法' },
  fewer: { label: '比它少几', find: 'rest', ask: (b, s) => `小明有 ${b} 张贴纸，小红比小明少 ${s} 张，小红有几张？`, hint: '小红的少，用减法' },
  change: { label: '付钱找零', find: 'rest', ask: (b, s) => `一本书 ${s} 元，付了 ${b} 元，应该找回几元？`, hint: '找回的钱 = 付的钱 − 书的价钱' },
};

export const wordProblem: QuizTemplate = {
  id: 'word-problem',
  name: '一步应用题',
  description: '一共、还剩、相差、比它多几或少几、找零',
  params: [
    { key: 'kinds', label: '哪几种问题', kind: 'multi', options: Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label })), default: ['total', 'left'] },
    { key: 'big', label: '较大的数（一共、原来的数）', kind: 'range', min: 2, max: 1000, default: [11, 50] },
    { key: 'small', label: '较小的数（变化、相差的数）', kind: 'range', min: 1, max: 999, default: [2, 9] },
  ],
  mistakes: [{ id: 'other-operation', label: '加法和减法用反了' }],
  check: (params) => (range(params, 'small')[0] < range(params, 'big')[0] ? null : '“较小的数”最小的那个，要比“较大的数”都小'),
  generate(params, random) {
    const kind = KINDS[pick(random, list(params, 'kinds'))]!;
    const [low, high] = range(params, 'small');
    const big = int(random, ...range(params, 'big'));
    const small = int(random, low, Math.min(high, big - 1));
    const rest = big - small;
    const answer = kind.find === 'sum' ? big : rest;
    return choices(random, {
      prompt: kind.ask(big, small, rest),
      answer,
      wrongs: [wrong(kind.find === 'sum' ? Math.abs(rest - small) : big + small, 'other-operation', kind.hint)],
      ...near(random, answer, 1),
    });
  },
};
