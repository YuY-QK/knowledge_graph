import { flag, num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const CELL = 26;
const FRAME = 5 * CELL;

export const tenFrame: VisualTemplate = {
  id: 'ten-frame',
  name: '十格图',
  params: [
    { key: 'a', label: '第一个数', kind: 'number', min: 0, max: 20, default: 9 },
    { key: 'b', label: '第二个数', kind: 'number', min: 0, max: 20, default: 5 },
    { key: 'makeTen', label: '画成凑十以后的样子', kind: 'toggle', default: false },
  ],
  check(params) {
    const a = num(params, 'a');
    const b = num(params, 'b');
    if (flag(params, 'makeTen')) return a + b <= 20 ? null : '两个数加起来不能超过 20';
    return a <= 10 && b <= 10 ? null : '每个数不能超过 10';
  },
  draw(params) {
    const a = num(params, 'a');
    const b = num(params, 'b');
    const makeTen = flag(params, 'makeTen');
    const shapes: Shape[] = [];
    // 不凑十时两个数各占一个十格；凑十时接着往下摆
    for (let i = 0; i < 20; i++) {
      const x = 8 + Math.floor(i / 10) * (FRAME + 20) + (i % 5) * CELL;
      const y = 8 + Math.floor((i % 10) / 5) * CELL;
      shapes.push({ kind: 'rect', x, y, width: CELL, height: CELL, tone: 'line' });
      const first = i < a;
      const second = makeTen ? i >= a && i < a + b : i >= 10 && i < 10 + b;
      if (first || second) shapes.push({ kind: 'circle', x: x + CELL / 2, y: y + CELL / 2, r: 9, tone: first ? 'primary' : 'accent' });
    }
    return { width: 16 + 2 * FRAME + 20, height: 16 + 2 * CELL, label: `${a} 加 ${b} 的十格图`, shapes };
  },
};
