import { num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const R = 60;
const C = 70;

export const fractionCircle: VisualTemplate = {
  id: 'fraction-circle',
  name: '圆形分数图',
  params: [
    { key: 'parts', label: '平均分成几份', kind: 'number', min: 2, max: 24, default: 4 },
    { key: 'shaded', label: '涂色几份', kind: 'number', min: 0, max: 24, default: 1 },
  ],
  check: (params) => (num(params, 'shaded') <= num(params, 'parts') ? null : '涂色的份数不能超过总份数'),
  draw(params) {
    const parts = num(params, 'parts');
    const shaded = num(params, 'shaded');
    const point = (i: number) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / parts;
      return `${(C + R * Math.cos(angle)).toFixed(1)} ${(C + R * Math.sin(angle)).toFixed(1)}`;
    };
    const shapes: Shape[] = Array.from({ length: parts }, (_, i) => ({
      kind: 'path',
      d: `M${C} ${C}L${point(i)}A${R} ${R} 0 0 1 ${point(i + 1)}Z`,
      tone: i < shaded ? 'accent' : 'empty',
    }));
    return { width: 2 * C, height: 2 * C, label: `圆平均分成 ${parts} 份，涂色 ${shaded} 份`, shapes };
  },
};
