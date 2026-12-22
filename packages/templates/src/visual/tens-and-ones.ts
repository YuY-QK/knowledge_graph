import { num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

export const tensAndOnes: VisualTemplate = {
  id: 'tens-and-ones',
  name: '一捆和几个',
  params: [{ key: 'ones', label: '几个一', kind: 'number', min: 0, max: 9, default: 4 }],
  draw(params) {
    const ones = num(params, 'ones');
    const shapes: Shape[] = [];
    for (let i = 0; i < 10; i++) shapes.push({ kind: 'rect', x: 8, y: 8 + i * 14, width: 22, height: 12, radius: 3, tone: 'primary' });
    for (let i = 0; i < ones; i++) {
      shapes.push({ kind: 'circle', x: 58 + (i % 3) * 26, y: 20 + Math.floor(i / 3) * 26, r: 10, tone: 'accent' });
    }
    return { width: 130, height: 152, label: `1 个十和 ${ones} 个一`, shapes };
  },
};
