import { num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const CELL = 58;
const PER_ROW = 5;

/** 每种图形画在一格里，(x, y) 是格子中心 */
const DRAW: Record<string, { name: string; at(x: number, y: number): Shape }> = {
  triangle: { name: '三角形', at: (x, y) => ({ kind: 'path', d: `M${x} ${y - 20}L${x + 22} ${y + 18}L${x - 22} ${y + 18}Z`, tone: 'accent' }) },
  circle: { name: '圆', at: (x, y) => ({ kind: 'circle', x, y, r: 20, tone: 'primary' }) },
  rectangle: { name: '长方形', at: (x, y) => ({ kind: 'rect', x: x - 25, y: y - 14, width: 50, height: 28, tone: 'empty' }) },
};
const KINDS = Object.keys(DRAW);

export const shapeSet: VisualTemplate = {
  id: 'shape-set',
  name: '一组图形',
  params: [
    { key: 'triangle', label: '几个三角形', kind: 'number', min: 0, max: 5, default: 3 },
    { key: 'circle', label: '几个圆', kind: 'number', min: 0, max: 5, default: 2 },
    { key: 'rectangle', label: '几个长方形', kind: 'number', min: 0, max: 5, default: 2 },
  ],
  check: (params) => (KINDS.some((kind) => num(params, kind) > 0) ? null : '至少要有一个图形'),
  draw(params) {
    // 轮流摆，同样的图形不挨在一起
    const left = Object.fromEntries(KINDS.map((kind) => [kind, num(params, kind)]));
    const order: string[] = [];
    while (KINDS.some((kind) => left[kind]! > 0)) {
      for (const kind of KINDS) if (left[kind]!-- > 0) order.push(kind);
    }
    return {
      width: Math.min(PER_ROW, order.length) * CELL + 4,
      height: Math.ceil(order.length / PER_ROW) * CELL,
      label: KINDS.map((kind) => `${num(params, kind)} 个${DRAW[kind]!.name}`).join('、'),
      shapes: order.map((kind, i) => DRAW[kind]!.at(2 + CELL / 2 + (i % PER_ROW) * CELL, CELL / 2 + Math.floor(i / PER_ROW) * CELL)),
    };
  },
};
