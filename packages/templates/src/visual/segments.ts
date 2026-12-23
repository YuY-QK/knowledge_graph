import { num, options, str } from '../params.ts';
import type { Shape, VisualTemplate } from '../types.ts';

const LEFT = 14;
const WIDE = 260;
/** 太短的一段也留出写数的地方 */
const LEAST = 52;
const Y = 40;
const KEYS = ['first', 'second', 'third'];

export const segments: VisualTemplate = {
  id: 'segments',
  name: '线段图',
  params: [
    { key: 'first', label: '第一段', kind: 'number', min: 1, max: 100000, default: 30 },
    { key: 'second', label: '第二段', kind: 'number', min: 1, max: 100000, default: 20 },
    { key: 'third', label: '第三段（0 表示没有）', kind: 'number', min: 0, max: 100000, default: 0 },
    { key: 'hide', label: '哪一个写成“？”', kind: 'choice', options: options(['total', '总数'], ['first', '第一段'], ['second', '第二段'], ['third', '第三段'], ['none', '都写出来']), default: 'total' },
  ],
  check: (params) => (str(params, 'hide') === 'third' && num(params, 'third') === 0 ? '没有第三段，不能把它写成“？”' : null),
  draw(params) {
    const hide = str(params, 'hide');
    const parts = KEYS.map((key) => ({ key, n: num(params, key) })).filter(({ n }) => n > 0);
    const total = parts.reduce((sum, { n }) => sum + n, 0);
    const write = (key: string, n: number) => (hide === key ? '?' : String(n));
    const widths = parts.map(({ n }) => LEAST + ((WIDE - LEAST * parts.length) * n) / total);
    const shapes: Shape[] = [];
    let x = LEFT;
    const tick = (at: number) => shapes.push({ kind: 'path', d: `M${at.toFixed(1)} ${Y - 7}L${at.toFixed(1)} ${Y + 7}`, tone: 'line' });
    parts.forEach(({ key, n }, i) => {
      const next = x + widths[i]!;
      shapes.push({ kind: 'path', d: `M${x.toFixed(1)} ${Y}L${next.toFixed(1)} ${Y}`, tone: 'line' }, { kind: 'text', x: (x + next) / 2, y: Y - 18, text: write(key, n), align: 'middle' });
      tick(x);
      x = next;
    });
    tick(x);
    // 下面的大括号表示总数
    const middle = (LEFT + x) / 2;
    const [y1, y2] = [Y + 16, Y + 24];
    shapes.push({ kind: 'path', d: `M${LEFT} ${y1}L${LEFT + 8} ${y2}L${middle - 8} ${y2}L${middle} ${y2 + 8}L${middle + 8} ${y2}L${x - 8} ${y2}L${x} ${y1}`, tone: 'line' });
    shapes.push({ kind: 'text', x: middle, y: y2 + 22, text: write('total', total), align: 'middle' });
    return { width: LEFT * 2 + WIDE, height: y2 + 36, label: '线段图', shapes };
  },
};
