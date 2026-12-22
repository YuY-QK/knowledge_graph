import { num, options, str } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';
import { CHART_ROWS, CHART_THEMES, type ChartTheme } from './chart-themes.ts';

const LEFT = 44;
const TOP = 40;
/** 一格的高和一项的宽 */
const ROW = 17;
const COLUMN = 54;
const BAR = 26;
const KEYS = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6'];

export const chart: VisualTemplate = {
  id: 'chart',
  name: '统计图',
  params: [
    { key: 'style', label: '哪种图', kind: 'choice', options: options(['bar', '条形'], ['line', '折线']), default: 'bar' },
    { key: 'theme', label: '统计什么', kind: 'choice', options: Object.entries(CHART_THEMES).map(([value, { title }]) => ({ value, label: title })), default: 'fruit' },
    { key: 'unit', label: '一格表示几', kind: 'number', min: 1, max: 100, default: 1 },
    { key: 'count', label: '一共几项', kind: 'number', min: 2, max: 6, default: 4 },
    ...KEYS.map((key, i) => ({ key, label: `第 ${i + 1} 项`, kind: 'number' as const, min: 0, max: 1000, default: i + 1 })),
  ],
  check(params) {
    if (KEYS.slice(0, num(params, 'count')).some((key) => num(params, key) > CHART_ROWS * num(params, 'unit'))) return `最多画 ${CHART_ROWS} 格，数太大了，请把“一格表示几”改大`;
    return str(params, 'style') === 'line' && !CHART_THEMES[str(params, 'theme') as ChartTheme].line ? '折线图要按时间排，请换一个统计的内容' : null;
  },
  draw(params) {
    const { title, unit, items } = CHART_THEMES[str(params, 'theme') as ChartTheme];
    const per = num(params, 'unit');
    const values = KEYS.slice(0, num(params, 'count')).map((key) => num(params, key));
    // 最少画 4 格，最高的上面留一格；凑成双数，隔一格写一个数
    const rows = Math.min(CHART_ROWS, Math.max(4, 2 * Math.ceil((Math.max(...values) / per + 1) / 2)));
    const bottom = TOP + rows * ROW;
    const right = LEFT + values.length * COLUMN;
    const x = (i: number) => LEFT + (i + 0.5) * COLUMN;
    const y = (value: number) => bottom - (value / per) * ROW;
    const shapes: Shape[] = [{ kind: 'text', x: 6, y: 14, text: `${title}（${unit}）`, align: 'start' }];
    for (let row = 0; row <= rows; row++) {
      shapes.push({ kind: 'path', d: `M${LEFT} ${bottom - row * ROW}L${right} ${bottom - row * ROW}`, tone: 'line' });
      if (row % 2 === 0) shapes.push({ kind: 'text', x: LEFT - 6, y: bottom - row * ROW, text: String(row * per), align: 'end' });
    }
    if (str(params, 'style') === 'line') {
      shapes.push({ kind: 'path', d: `M${values.map((value, i) => `${x(i)} ${y(value)}`).join('L')}`, tone: 'line' });
      values.forEach((value, i) => shapes.push({ kind: 'circle', x: x(i), y: y(value), r: 5, tone: 'primary' }));
    } else {
      values.forEach((value, i) => shapes.push({ kind: 'rect', x: x(i) - BAR / 2, y: y(value), width: BAR, height: bottom - y(value), tone: 'accent' }));
    }
    values.forEach((_, i) => shapes.push({ kind: 'text', x: x(i), y: bottom + 16, text: items[i]!, align: 'middle' }));
    return { width: right + 12, height: bottom + 32, label: `${title}统计图：${values.map((value, i) => `${items[i]} ${value} ${unit}`).join('，')}`, shapes };
  },
};
