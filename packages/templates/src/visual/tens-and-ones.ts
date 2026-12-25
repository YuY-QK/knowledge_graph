import { num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const BAR = 30;

export const tensAndOnes: VisualTemplate = {
  id: 'tens-and-ones',
  name: '几个十和几个一',
  params: [
    { key: 'tens', label: '几个十', kind: 'number', min: 0, max: 9, default: 1 },
    { key: 'ones', label: '几个一', kind: 'number', min: 0, max: 9, default: 4 },
  ],
  check: (params) => (num(params, 'tens') + num(params, 'ones') > 0 ? null : '几个十和几个一不能都是 0'),
  draw(params) {
    const tens = num(params, 'tens');
    const ones = num(params, 'ones');
    const shapes: Shape[] = [];
    for (let t = 0; t < tens; t++) {
      for (let i = 0; i < 10; i++) shapes.push({ kind: 'rect', x: 8 + t * BAR, y: 8 + i * 14, width: 22, height: 12, radius: 3, tone: 'primary' });
    }
    const left = 28 + tens * BAR;
    for (let i = 0; i < ones; i++) {
      shapes.push({ kind: 'circle', x: left + (i % 3) * 26, y: 20 + Math.floor(i / 3) * 26, r: 10, tone: 'accent' });
    }
    const width = left + (ones ? Math.min(3, ones) * 26 - 6 : -20);
    return { width: tens === 1 ? 130 : width, height: 152, label: `${tens} 个十和 ${ones} 个一`, shapes };
  },
};
