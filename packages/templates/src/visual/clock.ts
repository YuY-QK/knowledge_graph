import { flag, num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const C = 80;
const R = 72;

export const clock: VisualTemplate = {
  id: 'clock',
  name: '钟面',
  params: [
    { key: 'hour', label: '几时', kind: 'number', min: 0, max: 24, default: 3 },
    { key: 'minute', label: '几分', kind: 'number', min: 0, max: 59, default: 0 },
    { key: 'ticks', label: '画出每一分钟的小格', kind: 'toggle', default: true },
  ],
  draw(params) {
    const minute = num(params, 'minute');
    /** 从 12 点开始顺时针转 turn 圈，离中心 r */
    const at = (turn: number, r: number): [number, number] => {
      const angle = turn * 2 * Math.PI - Math.PI / 2;
      return [C + r * Math.cos(angle), C + r * Math.sin(angle)];
    };
    const line = (turn: number, from: number, to: number): string => `M${at(turn, from).map((n) => n.toFixed(1)).join(' ')}L${at(turn, to).map((n) => n.toFixed(1)).join(' ')}`;
    /** 指针画成细长的三角形，短而粗的是时针 */
    const hand = (turn: number, length: number, half: number, tone: 'primary' | 'accent'): Shape => {
      const points = [at(turn, length), at(turn + 0.25, half), at(turn + 0.5, 10), at(turn - 0.25, half)];
      return { kind: 'path', d: `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`, tone };
    };
    const shapes: Shape[] = [{ kind: 'circle', x: C, y: C, r: R, tone: 'empty' }];
    if (flag(params, 'ticks')) shapes.push({ kind: 'path', d: Array.from({ length: 60 }, (_, i) => line(i / 60, i % 5 ? R - 4 : R - 8, R)).join(''), tone: 'line' });
    for (let i = 1; i <= 12; i++) {
      const [x, y] = at(i / 12, R - 17);
      shapes.push({ kind: 'text', x, y, text: String(i), align: 'middle' });
    }
    shapes.push(hand((num(params, 'hour') + minute / 60) / 12, 28, 5, 'primary'), hand(minute / 60, 44, 3.5, 'accent'), { kind: 'circle', x: C, y: C, r: 5, tone: 'primary' });
    return { width: 2 * C, height: 2 * C, label: '钟面', shapes };
  },
};
