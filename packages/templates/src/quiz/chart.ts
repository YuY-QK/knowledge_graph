import type { Question, Random } from '@kg/core';
import { choices, near, wrong } from '../options.ts';
import { list, num, options } from '../params.ts';
import { pick, shuffle } from '../random.ts';
import type { QuizTemplate } from '../types.ts';
import { CHART_ROWS, CHART_THEMES, type ChartTheme } from '../visual/chart-themes.ts';

/** 图上的数据：每一项占几格，都不一样 */
interface Data {
  names: string[];
  grids: number[];
  per: number;
  unit: string;
}

const perHint = ({ per, unit }: Data) => `一格表示 ${per} ${unit}，先看清楚一格是多少`;

/** 问哪一项最多、最少 */
const extreme = (word: '多' | '少') => (data: Data, random: Random) => {
  const target = word === '多' ? Math.max(...data.grids) : Math.min(...data.grids);
  const answer = data.names[data.grids.indexOf(target)]!;
  return choices(random, {
    prompt: `看图，哪一项最${word}？`,
    answer,
    wrongs: shuffle(random, data.names.filter((name) => name !== answer)).map((name) => wrong(name, 'misread', `找画得最${word === '多' ? '高' : '低'}的`)),
    fill: () => answer,
    spare: () => answer,
  });
};

/** 问一个数。grids 是答案占几格，others 是常见的错误结果，也用格数表示 */
const amount = (prompt: string, data: Data, random: Random, grids: number, others: number[], hint: string) =>
  choices(random, {
    prompt: `看图，${prompt}（ ）${data.unit}`,
    answer: grids * data.per,
    wrongs: [data.per > 1 && wrong(grids, 'forgot-unit', perHint(data)), ...others.map((n) => wrong(n * data.per, 'misread', hint))],
    ...near(random, grids * data.per, 0, data.per),
  });

// 加一种问法在这里加一项
const ASKS: Record<string, { label: string; make(data: Data, random: Random): Question }> = {
  read: {
    label: '某一项是多少',
    make(data, random) {
      const i = Math.floor(random() * data.names.length);
      return amount(`“${data.names[i]}”有`, data, random, data.grids[i]!, [data.grids[(i + 1) % data.grids.length]!], '先找到这一项，再对着左边的数看');
    },
  },
  most: { label: '哪一项最多', make: extreme('多') },
  least: { label: '哪一项最少', make: extreme('少') },
  difference: {
    label: '相差多少',
    make(data, random) {
      const [i, j] = shuffle(random, data.grids.map((_, n) => n)).slice(0, 2).sort((a, b) => data.grids[b]! - data.grids[a]!) as [number, number];
      const [more, less] = [data.grids[i]!, data.grids[j]!];
      return amount(`“${data.names[i]}”比“${data.names[j]}”多`, data, random, more - less, [more, more + less], '求多多少，用多的减少的');
    },
  },
  total: {
    label: '一共多少',
    make(data, random) {
      const sum = data.grids.reduce((a, b) => a + b, 0);
      return amount('全部加起来一共', data, random, sum, [sum - data.grids.at(-1)!, sum - data.grids[0]!], '每一项都要加上，别漏掉');
    },
  },
};

export const chartQuiz: QuizTemplate = {
  id: 'chart',
  name: '看统计图',
  description: '看条形或折线统计图，读数、比多少、求一共',
  params: [
    { key: 'styles', label: '哪种图', kind: 'multi', options: options(['bar', '条形统计图'], ['line', '折线统计图']), default: ['bar'] },
    { key: 'ask', label: '问什么', kind: 'multi', options: Object.entries(ASKS).map(([value, a]) => ({ value, label: a.label })), default: Object.keys(ASKS) },
    { key: 'unit', label: '一格表示几', kind: 'number', min: 1, max: 100, default: 2 },
    { key: 'count', label: '一共几项', kind: 'number', min: 4, max: 6, default: 4 },
  ],
  mistakes: [
    { id: 'forgot-unit', label: '没看一格表示几' },
    { id: 'misread', label: '看错了项目或高低' },
  ],
  generate(params, random) {
    const style = pick(random, list(params, 'styles'));
    const theme = pick(random, (Object.keys(CHART_THEMES) as ChartTheme[]).filter((key) => style === 'bar' || CHART_THEMES[key].line));
    const { items, unit } = CHART_THEMES[theme];
    const count = num(params, 'count');
    const per = num(params, 'unit');
    const grids = shuffle(random, Array.from({ length: CHART_ROWS }, (_, i) => i + 1)).slice(0, count);
    const question = ASKS[pick(random, list(params, 'ask'))]!.make({ names: items.slice(0, count), grids, per, unit }, random);
    return {
      ...question,
      visual: { type: 'chart', style, theme, unit: per, count, ...Object.fromEntries(grids.map((n, i) => [`v${i + 1}`, n * per])) },
    };
  },
};
