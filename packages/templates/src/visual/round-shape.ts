import { num, options, str } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const NAMES = { circle: '圆', cylinder: '圆柱', cone: '圆锥' };
const LEFT = 20;
const TOP = 16;
/** 底面画成椭圆，竖着压扁 */
const FLAT = 0.3;

export const roundShape: VisualTemplate = {
  id: 'round-shape',
  name: '圆、圆柱、圆锥',
  params: [
    { key: 'shape', label: '什么图形', kind: 'choice', options: options(...Object.entries(NAMES)), default: 'circle' },
    { key: 'mark', label: '标出什么', kind: 'choice', options: options(['radius', '半径'], ['diameter', '直径'], ['none', '不标']), default: 'radius' },
    { key: 'radius', label: '半径（厘米）', kind: 'number', min: 1, max: 100, default: 3 },
    { key: 'height', label: '高（圆不用管）', kind: 'number', min: 1, max: 100, default: 6 },
  ],
  draw(params) {
    const shape = str(params, 'shape') as keyof typeof NAMES;
    const mark = str(params, 'mark');
    const [radius, height] = [num(params, 'radius'), num(params, 'height')];
    const size = mark === 'radius' ? `半径 ${radius} 厘米` : `直径 ${radius * 2} 厘米`;
    const label = `${NAMES[shape]}${mark === 'none' ? '' : `，${size}`}${shape === 'circle' || mark === 'none' ? '' : `，高 ${height} 厘米`}`;
    const shapes: Shape[] = [];
    if (shape === 'circle') {
      const r = 62;
      const [x, y] = [LEFT + r, TOP + r];
      shapes.push({ kind: 'circle', x, y, r, tone: 'empty' }, { kind: 'circle', x, y, r: 3, tone: 'primary' });
      if (mark !== 'none') {
        shapes.push({ kind: 'path', d: `M${mark === 'radius' ? x : x - r} ${y}L${x + r} ${y}`, tone: 'line' });
        // 圆里写不下，写在旁边
        shapes.push({ kind: 'text', x: x + r + 10, y, text: size, align: 'start' });
      }
      return { width: x + r + (mark === 'none' ? LEFT : 132), height: 2 * (TOP + r), label, shapes };
    }
    // 太扁或太瘦的不按真实比例画
    const ratio = Math.min(2, Math.max(0.5, (2 * radius) / height));
    const h = ratio > 1 ? 110 / ratio : 110;
    const r = (h * ratio) / 2;
    const flat = r * FLAT;
    const x = LEFT + r;
    const [top, bottom] = [TOP + (shape === 'cylinder' ? flat : 0), TOP + (shape === 'cylinder' ? flat : 0) + h];
    const f = (n: number) => n.toFixed(1);
    /** 椭圆的上半边（从左到右）和下半边（从右到左） */
    const half = (y: number, to: number) => `A${f(r)} ${f(flat)} 0 0 1 ${f(to)} ${f(y)}`;
    if (shape === 'cylinder') {
      shapes.push({ kind: 'path', d: `M${f(x - r)} ${f(top)}L${f(x - r)} ${f(bottom)}A${f(r)} ${f(flat)} 0 0 0 ${f(x + r)} ${f(bottom)}L${f(x + r)} ${f(top)}`, tone: 'empty' });
      shapes.push({ kind: 'path', d: `M${f(x - r)} ${f(top)}${half(top, x + r)}${half(top, x - r)}Z`, tone: 'empty' });
    } else {
      shapes.push({ kind: 'path', d: `M${f(x)} ${f(top)}L${f(x - r)} ${f(bottom)}A${f(r)} ${f(flat)} 0 0 0 ${f(x + r)} ${f(bottom)}Z`, tone: 'empty' });
      shapes.push({ kind: 'path', d: `M${f(x - r)} ${f(bottom)}${half(bottom, x + r)}`, tone: 'line' });
    }
    if (mark === 'none') return { width: x + r + LEFT, height: bottom + flat + 12, label, shapes };
    // 圆柱的半径画在上面那个底面，圆锥画在下面；高写在右边
    const base = shape === 'cylinder' ? top : bottom;
    shapes.push({ kind: 'path', d: `M${f(mark === 'radius' ? x : x - r)} ${f(base)}L${f(x + r)} ${f(base)}`, tone: 'line' });
    if (shape === 'cone') shapes.push({ kind: 'path', d: `M${f(x)} ${f(top)}L${f(x)} ${f(bottom)}`, tone: 'line' });
    shapes.push({ kind: 'text', x: x + r + 10, y: shape === 'cylinder' ? base : bottom, text: size, align: 'start' });
    shapes.push({ kind: 'text', x: x + r + 10, y: shape === 'cylinder' ? Math.max(base + 26, (top + bottom) / 2 + 8) : (top + bottom) / 2 - 6, text: `高 ${height} 厘米`, align: 'start' });
    return { width: x + r + 132, height: Math.max(bottom + flat + 12, base + 48), label, shapes };
  },
};
