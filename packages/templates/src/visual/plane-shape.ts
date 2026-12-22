import { flag, num, options, str } from '../params.ts';
import type { Drawing, Params, Shape, Tone, VisualTemplate } from '../types.ts';

type Point = [number, number];

/** 图形画在这么大的框里，四周留出写字的地方 */
const BOX = { width: 200, height: 130 };
const SIDE = 60;
/** 高旁边写得下“高 12 厘米”要这么宽 */
const ROOM = 88;
const ABOVE = 28;
const BELOW = 30;

const NAMES = {
  square: '正方形',
  rectangle: '长方形',
  parallelogram: '平行四边形',
  triangle: '三角形',
  trapezoid: '梯形',
  circle: '圆',
  composite: '长方形和三角形拼成的图形',
};

const path = (points: Point[], tone: Tone, close = true): Shape => ({
  kind: 'path',
  d: `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`,
  tone,
});

export const planeShape: VisualTemplate = {
  id: 'plane-shape',
  name: '平面图形',
  params: [
    { key: 'shape', label: '什么图形', kind: 'choice', options: options(...Object.entries(NAMES)), default: 'rectangle' },
    { key: 'base', label: '底（梯形是下底）', kind: 'number', min: 1, max: 50, default: 6 },
    { key: 'height', label: '高', kind: 'number', min: 1, max: 50, default: 4 },
    { key: 'top', label: '梯形的上底，或组合图形里三角形的高', kind: 'number', min: 1, max: 50, default: 3 },
    { key: 'measured', label: '标出长度（厘米）', kind: 'toggle', default: false },
  ],
  check(params) {
    if (str(params, 'shape') === 'trapezoid' && num(params, 'top') >= num(params, 'base')) return '梯形的上底要比下底短';
    if (flag(params, 'measured') && ['circle', 'square'].includes(str(params, 'shape'))) return '圆和正方形不能标底和高';
    return null;
  },
  draw: (params) => (str(params, 'shape') === 'circle' ? circle() : polygon(params)),
};

function circle(): Drawing {
  return { width: 140, height: 140, label: NAMES.circle, shapes: [{ kind: 'circle', x: 70, y: 70, r: 60, tone: 'accent' }] };
}

function polygon(params: Params): Drawing {
  const shape = str(params, 'shape') as Exclude<keyof typeof NAMES, 'circle'>;
  const measured = flag(params, 'measured');
  const base = num(params, 'base');
  const height = shape === 'square' ? base : num(params, 'height');
  const top = num(params, 'top');
  const tall = shape === 'composite' ? height + top : height;
  // 太扁或太瘦的图形不按真实比例画，免得看不清
  const ratio = Math.min(2.2, Math.max(0.8, base / tall));
  const scale = shape === 'square' ? { w: 110, h: 110 } : ratio > BOX.width / BOX.height ? { w: BOX.width, h: BOX.width / ratio } : { w: BOX.height * ratio, h: BOX.height };
  const { w, h } = scale;
  const slant = shape === 'parallelogram' ? h * 0.45 : 0;
  const left = SIDE;
  const right = left + w;
  const y0 = ABOVE;
  const y1 = y0 + h;
  // 标长度时画成线条图，看得清高在哪里
  const tone: Tone = measured ? 'empty' : 'accent';
  const shapes: Shape[] = [];
  const text = (x: number, y: number, value: string, align: 'start' | 'middle' | 'end' = 'middle') => shapes.push({ kind: 'text', x, y, text: value, align });
  /** 图形里面的高，用细线画出来 */
  const altitude = (x: number, from: number, to: number) => shapes.push(path([[x, from], [x, to]], 'line', false), path([[x, to - 9], [x + 9, to - 9], [x + 9, to]], 'line', false));

  if (shape === 'composite') {
    const roof = y0 + (h * top) / tall;
    const middle = left + w / 2;
    shapes.push(path([[left, roof], [right, roof], [right, y1], [left, y1]], tone), path([[left, roof], [middle, y0], [right, roof]], tone));
    if (measured) {
      altitude(middle, y0, roof);
      text(right + 8, (roof + y1) / 2, `${height} 厘米`, 'start');
      text(right - w / 8, (y0 + roof) / 2 - 4, `高 ${top} 厘米`, 'start');
      text(middle, y1 + 16, `${base} 厘米`);
    }
  } else {
    const upper: Record<typeof shape, Point[]> = {
      square: [[left, y0], [right, y0]],
      rectangle: [[left, y0], [right, y0]],
      parallelogram: [[left + slant, y0], [right + slant, y0]],
      triangle: [[left + w * 0.35, y0]],
      trapezoid: [[left + w * 0.2, y0], [left + w * (0.2 + Math.min(0.7, Math.max(0.2, top / base))), y0]],
    };
    const points = upper[shape];
    shapes.push(path([...points, [right, y1], [left, y1]], tone));
    if (measured) {
      const x = points[0]![0];
      const corner = points.at(-1)![0];
      if (shape === 'rectangle') {
        text(right + 8, (y0 + y1) / 2, `${height} 厘米`, 'start');
      } else {
        altitude(x, y0, y1);
        // 写在高的右边；图形太窄写不下，就写到图形外面
        const inside = (corner + right) / 2 - x > ROOM;
        text(inside ? x + 10 : Math.max(right, corner) + 8, (y0 + y1) / 2, `高 ${height} 厘米`, 'start');
      }
      text((left + right) / 2, y1 + 16, `${base} 厘米`);
      if (shape === 'trapezoid') text((points[0]![0] + points[1]![0]) / 2, y0 - 14, `${top} 厘米`);
    }
  }
  const label = measured ? `${NAMES[shape]}，底 ${base} 厘米，高 ${height} 厘米` : NAMES[shape];
  return { width: left + w + slant + (measured ? 96 : SIDE), height: y1 + BELOW, label, shapes };
}
