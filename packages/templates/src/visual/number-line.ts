import { num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const TOP = 34;

export const numberLine: VisualTemplate = {
  id: 'number-line',
  name: '数轴',
  params: [
    { key: 'start', label: '最左边的数', kind: 'number', min: -1000, max: 100000, default: 0 },
    { key: 'step', label: '一格表示几', kind: 'number', min: 1, max: 10000, default: 1 },
    { key: 'count', label: '一共几格', kind: 'number', min: 2, max: 12, default: 10 },
    { key: 'mark', label: '箭头指着第几格（0 表示没有）', kind: 'number', min: 0, max: 12, default: 0 },
  ],
  check: (params) => (num(params, 'mark') <= num(params, 'count') ? null : '箭头不能指到数轴外面'),
  draw(params) {
    const [start, step, count, mark] = ['start', 'step', 'count', 'mark'].map((key) => num(params, key)) as [number, number, number, number];
    const labels = Array.from({ length: count + 1 }, (_, i) => String(start + i * step).replace('-', '−'));
    // 数越长，格子越宽，免得挤在一起
    const gap = Math.max(26, Math.max(...labels.map((text) => text.length)) * 10 + 8);
    const left = gap / 2 + 8;
    const x = (i: number) => left + i * gap;
    const end = x(count) + 22;
    const shapes: Shape[] = [{ kind: 'path', d: `M${left - 12} ${TOP}L${end} ${TOP}M${end - 7} ${TOP - 5}L${end} ${TOP}L${end - 7} ${TOP + 5}`, tone: 'line' }];
    labels.forEach((text, i) => {
      shapes.push({ kind: 'path', d: `M${x(i)} ${TOP - 6}L${x(i)} ${TOP}`, tone: 'line' });
      // 箭头指着的那个数要孩子填
      shapes.push({ kind: 'text', x: x(i), y: TOP + 18, text: mark > 0 && i === mark ? '?' : text, align: 'middle' });
    });
    if (mark > 0) shapes.push({ kind: 'path', d: `M${x(mark)} ${TOP - 8}L${x(mark) - 7} ${TOP - 24}L${x(mark) + 7} ${TOP - 24}Z`, tone: 'accent' });
    return { width: end + 8, height: TOP + 34, label: '数轴', shapes };
  },
};
