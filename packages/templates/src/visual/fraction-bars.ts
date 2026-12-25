import { raw } from '../fraction.ts';
import { num } from '../params.ts';
import type { Params, ParamSpec, Shape, VisualTemplate } from '../types.ts';

const ROWS = [1, 2, 3, 4];
const BAR = 240;
const ROW = 40;

const rowParams = (row: number): ParamSpec[] => [
  { key: `parts${row}`, label: `第 ${row} 条分成几份${row > 1 ? '（0 表示不画）' : ''}`, kind: 'number', min: row > 1 ? 0 : 1, max: 24, default: row > 1 ? 0 : 4 },
  { key: `shaded${row}`, label: `第 ${row} 条涂色几份`, kind: 'number', min: 0, max: 24, default: row > 1 ? 0 : 1 },
  { key: `extra${row}`, label: `第 ${row} 条另一种颜色几份`, kind: 'number', min: 0, max: 24, default: 0 },
];

const read = (params: Params, row: number) => ({
  parts: num(params, `parts${row}`),
  shaded: num(params, `shaded${row}`),
  extra: num(params, `extra${row}`),
});

export const fractionBars: VisualTemplate = {
  id: 'fraction-bars',
  name: '条形分数图',
  params: ROWS.flatMap(rowParams),
  check(params) {
    const bad = ROWS.find((row) => {
      const { parts, shaded, extra } = read(params, row);
      return shaded + extra > parts;
    });
    return bad ? `第 ${bad} 条涂色的份数不能超过总份数` : null;
  },
  draw(params) {
    const rows = ROWS.map((row) => read(params, row)).filter((row) => row.parts > 0);
    const shapes: Shape[] = [];
    rows.forEach(({ parts, shaded, extra }, index) => {
      const y = 2 + index * ROW;
      const width = BAR / parts;
      for (let i = 0; i < parts; i++) {
        const tone = i < shaded ? 'primary' : i < shaded + extra ? 'accent' : 'empty';
        shapes.push({ kind: 'rect', x: round(2 + i * width), y, width: round(width), height: 28, tone });
      }
      // 右边的文字：两种颜色写成相加的式子，全涂满写明等于 1
      const text = extra ? `${raw(shaded, parts)} + ${raw(extra, parts)}` : `${raw(shaded, parts)}${shaded === parts ? ' = 1' : ''}`;
      shapes.push({ kind: 'text', x: BAR + 14, y: y + 14, text, align: 'start' });
    });
    const label = rows.map((r) => `平均分成 ${r.parts} 份，涂色 ${r.shaded + r.extra} 份`).join('；');
    return { width: 360, height: rows.length * ROW - 8, label, shapes };
  },
};

const round = (n: number) => Math.round(n * 10) / 10;
