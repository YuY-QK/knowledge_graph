import { flag, num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const SIDE = 92;
const PAD = 14;

export const angle: VisualTemplate = {
  id: 'angle',
  name: '角',
  params: [
    { key: 'degrees', label: '多少度', kind: 'number', min: 1, max: 360, default: 60 },
    { key: 'measured', label: '标出度数', kind: 'toggle', default: true },
  ],
  draw(params) {
    const degrees = num(params, 'degrees');
    const at = (turn: number, r: number): [number, number] => [r * Math.cos((turn * Math.PI) / 180), -r * Math.sin((turn * Math.PI) / 180)];
    const label = flag(params, 'measured') ? `${degrees}°` : '';
    // 度数写在角的中间；角小就写远一点，免得碰到边
    const words = at(degrees / 2, degrees < 40 ? 74 : 46);
    // 直角画成小方块，其余画弧
    const arc = degrees === 90
      ? 'M16 0L16 -16L0 -16'
      : `M${at(0, 22).join(' ')}` + [1, 2, 3, 4].map((i) => `A22 22 0 0 0 ${at((degrees * i) / 4, 22).map((n) => n.toFixed(1)).join(' ')}`).join('');
    const points = [[0, 0], at(0, SIDE), at(degrees, SIDE), at(degrees / 2, 24), ...(label ? [[words[0] - 22, words[1] - 10], [words[0] + 22, words[1] + 10]] : [])] as [number, number][];
    const [x0, y0] = [Math.min(...points.map(([x]) => x)) - PAD, Math.min(...points.map(([, y]) => y)) - PAD];
    const shift = (d: string) => d.replace(/([MLA])([^MLA]+)/g, (_, command: string, rest: string) => {
      const n = rest.trim().split(' ').map(Number);
      const [x, y] = n.slice(-2) as [number, number];
      return `${command}${[...n.slice(0, -2), (x - x0).toFixed(1), (y - y0).toFixed(1)].join(' ')}`;
    });
    const end = at(degrees, SIDE);
    const shapes: Shape[] = [
      { kind: 'path', d: shift(arc), tone: 'line' },
      { kind: 'path', d: shift(`M${SIDE} 0L0 0L${end.map((n) => n.toFixed(1)).join(' ')}`), tone: 'line' },
      { kind: 'circle', x: -x0, y: -y0, r: 3.5, tone: 'primary' },
    ];
    if (label) shapes.push({ kind: 'text', x: words[0] - x0, y: words[1] - y0, text: label, align: 'middle' });
    return {
      width: Math.max(...points.map(([x]) => x)) - x0 + PAD, height: Math.max(...points.map(([, y]) => y)) - y0 + PAD, label: label ? `${degrees} 度的角` : '一个角', shapes,
    };
  },
};
