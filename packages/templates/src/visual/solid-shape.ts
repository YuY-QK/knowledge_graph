import { num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const LEFT = 74;
const TOP = 12;
/** 最长的边画这么长；太短的边也至少画 SMALL，免得看不清 */
const LONG = 130;
const SMALL = 36;

export const solidShape: VisualTemplate = {
  id: 'solid-shape',
  name: '长方体和正方体',
  params: [
    { key: 'length', label: '长', kind: 'number', min: 1, max: 100, default: 5 },
    { key: 'width', label: '宽', kind: 'number', min: 1, max: 100, default: 3 },
    { key: 'height', label: '高', kind: 'number', min: 1, max: 100, default: 4 },
  ],
  draw(params) {
    const [length, width, height] = ['length', 'width', 'height'].map((key) => num(params, key)) as [number, number, number];
    const longest = Math.max(length, width, height);
    const [w, d, h] = [length, width, height].map((n) => Math.max(SMALL, (n / longest) * LONG)) as [number, number, number];
    // 宽往右上方斜着画，画成一半长
    const slant = Math.round(d * 0.4);
    const [x0, x1, y0, y1] = [LEFT, LEFT + Math.round(w), TOP + slant, TOP + slant + Math.round(h)];
    const face = (...points: [number, number][]): Shape => ({ kind: 'path', d: `M${points.map(([x, y]) => `${x} ${y}`).join('L')}Z`, tone: 'empty' });
    return {
      width: x1 + slant + 82,
      height: y1 + 32,
      label: length === width && width === height ? `正方体，棱长 ${length} 厘米` : `长方体，长 ${length} 厘米，宽 ${width} 厘米，高 ${height} 厘米`,
      shapes: [
        face([x0, y0], [x1, y0], [x1, y1], [x0, y1]),
        face([x0, y0], [x0 + slant, y0 - slant], [x1 + slant, y0 - slant], [x1, y0]),
        face([x1, y0], [x1 + slant, y0 - slant], [x1 + slant, y1 - slant], [x1, y1]),
        { kind: 'text', x: (x0 + x1) / 2, y: y1 + 16, text: `${length} 厘米`, align: 'middle' },
        { kind: 'text', x: x0 - 8, y: (y0 + y1) / 2, text: `${height} 厘米`, align: 'end' },
        { kind: 'text', x: x1 + slant / 2 + 10, y: y1 - slant / 2 + 6, text: `${width} 厘米`, align: 'start' },
      ],
    };
  },
};
