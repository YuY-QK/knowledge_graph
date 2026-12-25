import { num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

export const dots: VisualTemplate = {
  id: 'dots',
  name: '圆点图',
  params: [
    { key: 'count', label: '每组个数', kind: 'number', min: 1, max: 30, default: 3 },
    { key: 'second', label: '另一组的个数（0 表示没有）', kind: 'number', min: 0, max: 30, default: 0 },
    { key: 'groups', label: '相同的组数', kind: 'number', min: 1, max: 10, default: 1 },
    { key: 'highlight', label: '突出第几组（0 表示不突出）', kind: 'number', min: 0, max: 10, default: 0 },
  ],
  check(params) {
    if (num(params, 'second') > 0 && num(params, 'groups') > 1) return '有另一组时，相同的组数要填 1';
    if (num(params, 'highlight') > num(params, 'groups')) return '突出的组不能超过组数';
    return null;
  },
  draw(params) {
    const count = num(params, 'count');
    const second = num(params, 'second');
    const highlight = num(params, 'highlight');
    const groups: { n: number; accent: boolean }[] = Array.from({ length: num(params, 'groups') }, (_, i) => ({ n: count, accent: i === highlight - 1 }));
    if (second > 0) groups.push({ n: second, accent: true });
    const shapes: Shape[] = [];
    let x0 = 8;
    let height = 0;
    // 每组一行最多 5 个
    for (const group of groups) {
      for (let i = 0; i < group.n; i++) {
        shapes.push({ kind: 'circle', x: x0 + 13 + (i % 5) * 26, y: 21 + Math.floor(i / 5) * 26, r: 10, tone: group.accent ? 'accent' : 'primary' });
      }
      height = Math.max(height, Math.ceil(group.n / 5) * 26 + 16);
      x0 += Math.min(5, group.n) * 26 + 22;
    }
    return { width: x0 - 14, height: height + 4, label: '圆点图', shapes };
  },
};
