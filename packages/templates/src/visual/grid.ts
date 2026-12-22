import { num } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const CELL = 34;
const LEFT = 58;

export const grid: VisualTemplate = {
  id: 'grid',
  name: '方格和位置',
  params: [
    { key: 'columns', label: '一共几列', kind: 'number', min: 2, max: 8, default: 6 },
    { key: 'rows', label: '一共几行', kind: 'number', min: 2, max: 6, default: 5 },
    { key: 'column', label: '圆点在第几列', kind: 'number', min: 1, max: 8, default: 3 },
    { key: 'row', label: '圆点在第几行', kind: 'number', min: 1, max: 6, default: 2 },
  ],
  check: (params) => (num(params, 'column') <= num(params, 'columns') && num(params, 'row') <= num(params, 'rows') ? null : '圆点不能画到格子外面'),
  draw(params) {
    const [columns, rows, column, row] = ['columns', 'rows', 'column', 'row'].map((key) => num(params, key)) as [number, number, number, number];
    // 第 1 行在最下面
    const x = (c: number) => LEFT + (c - 1) * CELL;
    const y = (r: number) => 14 + (rows - r) * CELL;
    const shapes: Shape[] = [];
    for (let c = 1; c <= columns; c++) {
      shapes.push({ kind: 'path', d: `M${x(c)} ${y(rows)}L${x(c)} ${y(1)}`, tone: 'line' }, { kind: 'text', x: x(c), y: y(1) + 20, text: String(c), align: 'middle' });
    }
    for (let r = 1; r <= rows; r++) {
      shapes.push({ kind: 'path', d: `M${x(1)} ${y(r)}L${x(columns)} ${y(r)}`, tone: 'line' }, { kind: 'text', x: x(1) - 16, y: y(r), text: String(r), align: 'middle' });
    }
    shapes.push({ kind: 'text', x: x(columns) + 16, y: y(1) + 20, text: '列', align: 'start' }, { kind: 'text', x: x(1) - 32, y: y(rows), text: '行', align: 'end' });
    shapes.push({ kind: 'circle', x: x(column), y: y(row), r: 10, tone: 'accent' });
    return { width: x(columns) + 40, height: y(1) + 34, label: `${columns} 列 ${rows} 行的方格，圆点在第 ${column} 列第 ${row} 行`, shapes };
  },
};
