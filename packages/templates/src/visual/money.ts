import { num } from '../params.ts';
import type { ParamSpec, Shape, VisualTemplate } from '../types.ts';

/** 纸币画成长条，硬币画成圆；只写面值，不画真钱的图案 */
const PIECES = [
  { key: 'yuan10', text: '10 元', note: true },
  { key: 'yuan5', text: '5 元', note: true },
  { key: 'yuan1', text: '1 元', note: true },
  { key: 'jiao5', text: '5 角', note: false },
  { key: 'jiao1', text: '1 角', note: false },
];
const PER_ROW = 4;
const WIDTH = 82;
const HEIGHT = 58;

export const moneyPicture: VisualTemplate = {
  id: 'money',
  name: '人民币',
  params: PIECES.map(({ key, text }): ParamSpec => ({ key, label: `几个 ${text}`, kind: 'number', min: 0, max: 9, default: key === 'yuan1' ? 2 : 0 })),
  check: (params) => (PIECES.some(({ key }) => num(params, key) > 0) ? null : '至少要有一张钱'),
  draw(params) {
    const pieces = PIECES.flatMap((piece) => Array<(typeof PIECES)[number]>(num(params, piece.key)).fill(piece));
    const shapes = pieces.flatMap(({ text, note }, i): Shape[] => {
      const x = 4 + (i % PER_ROW) * WIDTH;
      const y = 4 + Math.floor(i / PER_ROW) * HEIGHT;
      const [cx, cy] = [x + (WIDTH - 8) / 2, y + (HEIGHT - 8) / 2];
      return [
        note ? { kind: 'rect', x, y: y + 5, width: WIDTH - 8, height: HEIGHT - 18, radius: 5, tone: 'empty' } : { kind: 'circle', x: cx, y: cy, r: 24, tone: 'empty' },
        { kind: 'text', x: cx, y: cy, text, align: 'middle' },
      ];
    });
    const label = PIECES.filter(({ key }) => num(params, key) > 0).map(({ key, text }) => `${num(params, key)} 个 ${text}`).join('，');
    return { width: Math.min(PER_ROW, pieces.length) * WIDTH, height: Math.ceil(pieces.length / PER_ROW) * HEIGHT, label, shapes };
  },
};
