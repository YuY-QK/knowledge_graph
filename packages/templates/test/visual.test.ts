import type { VisualSpec } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { drawVisual, validate, visualTemplates, type Drawing, type Shape } from '../src/index.ts';

const draw = (spec: VisualSpec): Drawing => {
  const result = drawVisual(spec);
  if (!result.ok) throw new Error(`画不出来：${result.message}`);
  return result.drawing;
};
const of = <K extends Shape['kind']>(drawing: Drawing, kind: K) => drawing.shapes.filter((s): s is Extract<Shape, { kind: K }> => s.kind === kind);

/** 图形占到的几个角点；文字只看起点 */
function points(shape: Shape): [number, number][] {
  if (shape.kind === 'circle') return [[shape.x - shape.r, shape.y - shape.r], [shape.x + shape.r, shape.y + shape.r]];
  if (shape.kind === 'rect') return [[shape.x, shape.y], [shape.x + shape.width, shape.y + shape.height]];
  if (shape.kind === 'text') return [[shape.x, shape.y]];
  const n = shape.d.match(/-?[\d.]+/g)!.map(Number);
  // 直线图形：M x y L x y …
  if (!shape.d.includes('A')) return Array.from({ length: n.length / 2 }, (_, i) => [n[2 * i]!, n[2 * i + 1]!]);
  // 扇形：M x y L x y A r r 0 0 1 x y Z
  return [[n[0]!, n[1]!], [n[2]!, n[3]!], [n[9]!, n[10]!]];
}

function inside(drawing: Drawing) {
  for (const [x, y] of drawing.shapes.flatMap(points)) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThanOrEqual(drawing.width);
    expect(y).toBeLessThanOrEqual(drawing.height);
  }
  expect(drawing.label).not.toBe('');
}

describe('插图', () => {
  it('编号固定', () => {
    expect([...visualTemplates.keys()]).toEqual(['dots', 'ten-frame', 'tens-and-ones', 'fraction-circle', 'fraction-bars', 'plane-shape', 'shape-set', 'money', 'grid', 'solid-shape', 'chart']);
  });

  it.each([
    [{ type: 'dots', count: 1 }, 1, 0],
    [{ type: 'dots', count: 30, second: 30 }, 60, 30],
    [{ type: 'dots', count: 30, groups: 10, highlight: 10 }, 300, 30],
    [{ type: 'dots', count: 2, groups: 3, highlight: 1 }, 6, 2],
  ])('圆点图 %j', (spec, total, accent) => {
    const drawing = draw(spec);
    expect(of(drawing, 'circle')).toHaveLength(total);
    expect(of(drawing, 'circle').filter((c) => c.tone === 'accent')).toHaveLength(accent);
    inside(drawing);
  });

  it.each([
    [9, 5, true],
    [20, 0, true],
    [10, 10, false],
    [0, 0, false],
  ])('十格图 %i 和 %i', (a, b, makeTen) => {
    const drawing = draw({ type: 'ten-frame', a, b, makeTen });
    expect(of(drawing, 'rect')).toHaveLength(20);
    expect(of(drawing, 'circle')).toHaveLength(a + b);
    expect(of(drawing, 'circle').filter((c) => c.tone === 'primary')).toHaveLength(a);
    // 圆点各占一格
    expect(new Set(of(drawing, 'circle').map((c) => `${c.x},${c.y}`)).size).toBe(a + b);
    inside(drawing);
  });

  it.each([[1, 0], [1, 4], [1, 9], [0, 1], [3, 5], [9, 0], [9, 9]])('%i 个十和 %i 个一', (tens, ones) => {
    const drawing = draw({ type: 'tens-and-ones', tens, ones });
    expect(of(drawing, 'rect')).toHaveLength(tens * 10);
    expect(of(drawing, 'circle')).toHaveLength(ones);
    inside(drawing);
  });

  it.each([
    [2, 0],
    [8, 3],
    [24, 24],
  ])('圆分成 %i 份涂 %i 份', (parts, shaded) => {
    const drawing = draw({ type: 'fraction-circle', parts, shaded });
    expect(of(drawing, 'path')).toHaveLength(parts);
    expect(of(drawing, 'path').filter((p) => p.tone === 'accent')).toHaveLength(shaded);
    inside(drawing);
  });

  it('条形分数图：每条的格子数、颜色和右边的文字', () => {
    const drawing = draw({ type: 'fraction-bars', parts1: 12, shaded1: 5, extra1: 1, parts2: 5, shaded2: 5, parts3: 2, shaded3: 1 });
    const rects = of(drawing, 'rect');
    expect(rects).toHaveLength(19);
    expect(rects.filter((r) => r.tone === 'primary')).toHaveLength(11);
    expect(rects.filter((r) => r.tone === 'accent')).toHaveLength(1);
    expect(of(drawing, 'text').map((t) => t.text)).toEqual(['{5/12} + {1/12}', '{5/5} = 1', '{1/2}']);
    inside(drawing);
  });

  it('条形分数图画满 4 条、每条 24 份也不超出', () => {
    const rows = Object.fromEntries([1, 2, 3, 4].flatMap((i) => [[`parts${i}`, 24], [`shaded${i}`, 12], [`extra${i}`, 12]]));
    const drawing = draw({ type: 'fraction-bars', ...rows });
    expect(of(drawing, 'rect')).toHaveLength(96);
    inside(drawing);
  });

  it.each(['rectangle', 'parallelogram', 'triangle', 'trapezoid', 'composite'])('标长度的 %s 太扁太瘦也画得下，数字都写上', (shape) => {
    for (const [base, height, top] of [[6, 4, 3], [50, 2, 49], [2, 50, 1], [12, 10, 11]] as const) {
      const drawing = draw({ type: 'plane-shape', shape, base, height, top, measured: true });
      const texts = of(drawing, 'text').map((t) => t.text).join(' ');
      expect(texts).toContain(`${base} 厘米`);
      expect(texts).toContain(`${height} 厘米`);
      if (['trapezoid', 'composite'].includes(shape)) expect(texts).toContain(`${top} 厘米`);
      inside(drawing);
      // 写在右边的字也不出界：一个字最宽 16
      for (const t of of(drawing, 'text')) if (t.align === 'start') expect(t.x + t.text.length * 12).toBeLessThanOrEqual(drawing.width);
    }
  });

  it.each(['square', 'rectangle', 'parallelogram', 'triangle', 'circle'])('认图形用的 %s 不写字', (shape) => {
    const drawing = draw({ type: 'plane-shape', shape });
    expect(of(drawing, 'text')).toHaveLength(0);
    inside(drawing);
  });

  it('一组图形、人民币、方格', () => {
    const set = draw({ type: 'shape-set', triangle: 5, circle: 4, rectangle: 3 });
    expect([of(set, 'path').length, of(set, 'circle').length, of(set, 'rect').length]).toEqual([5, 4, 3]);
    inside(set);
    const cash = draw({ type: 'money', yuan10: 1, yuan5: 1, yuan1: 3, jiao5: 1, jiao1: 3 });
    expect(of(cash, 'text').map((t) => t.text)).toEqual(['10 元', '5 元', '1 元', '1 元', '1 元', '5 角', '1 角', '1 角', '1 角']);
    inside(cash);
    // 第 1 列第 1 行在左下角
    const [low, high] = [draw({ type: 'grid', column: 1, row: 1 }), draw({ type: 'grid', columns: 8, rows: 6, column: 8, row: 6 })];
    expect(of(high, 'circle')[0]!.x).toBeGreaterThan(of(low, 'circle')[0]!.x);
    expect(of(high, 'circle')[0]!.y).toBeLessThan(of(low, 'circle')[0]!.y);
    inside(low);
    inside(high);
  });

  it('立体图形：太长太扁也画得下，长宽高都写上', () => {
    for (const [length, width, height] of [[5, 3, 4], [100, 1, 1], [1, 1, 100], [1, 100, 1], [6, 6, 6]] as const) {
      const drawing = draw({ type: 'solid-shape', length, width, height });
      expect(of(drawing, 'path')).toHaveLength(3);
      expect(of(drawing, 'text').map((t) => t.text)).toEqual([length, height, width].map((n) => `${n} 厘米`));
      inside(drawing);
      for (const t of of(drawing, 'text')) {
        if (t.align === 'start') expect(t.x + t.text.length * 12).toBeLessThanOrEqual(drawing.width);
        if (t.align === 'end') expect(t.x - t.text.length * 12).toBeGreaterThanOrEqual(-12);
      }
    }
  });

  it('统计图：数越大画得越高，最多的也不出界', () => {
    const bars = draw({ type: 'chart', unit: 5, count: 4, v1: 10, v2: 50, v3: 0, v4: 25 });
    expect(of(bars, 'rect').map((r) => r.height)).toEqual([2, 10, 0, 5].map((n) => n * 17));
    expect(of(bars, 'text').map((t) => t.text)).toEqual(expect.arrayContaining(['喜欢吃的水果（人）', '0', '10', '50', '苹果', '桃子']));
    inside(bars);
    const line = draw({ type: 'chart', style: 'line', theme: 'month', unit: 1, count: 6 });
    expect(of(line, 'circle')).toHaveLength(6);
    inside(line);
  });

  it.each([
    [{ type: 'tens-and-ones', tens: 0, ones: 0 }],
    [{ type: 'plane-shape', shape: 'trapezoid', base: 4, top: 4 }],
    [{ type: 'plane-shape', shape: 'circle', measured: true }],
    [{ type: 'shape-set', triangle: 0, circle: 0, rectangle: 0 }],
    [{ type: 'money', yuan1: 0 }],
    [{ type: 'grid', columns: 3, column: 4 }],
    [{ type: 'chart', unit: 1, v1: 11 }],
    [{ type: 'chart', style: 'line', theme: 'fruit' }],
    [{ type: 'dots', count: 31 }],
    [{ type: 'dots', count: 3, second: 3, groups: 2 }],
    [{ type: 'dots', count: 3, highlight: 2 }],
    [{ type: 'ten-frame', a: 11, b: 0 }],
    [{ type: 'ten-frame', a: 15, b: 6, makeTen: true }],
    [{ type: 'tens-and-ones', ones: 10 }],
    [{ type: 'fraction-circle', parts: 4, shaded: 5 }],
    [{ type: 'fraction-bars', parts1: 4, shaded1: 3, extra1: 2 }],
    [{ type: 'fraction-bars', shaded2: 1 }],
    [{ type: 'nothing' }],
  ])('%j 画不出来时说明原因', (spec) =>
    expect(drawVisual(spec as VisualSpec)).toEqual({ ok: false, message: expect.stringMatching(/.+/) }));

  it('不合理的参数有中文说明', () => {
    const result = validate(visualTemplates.get('fraction-circle')!, { parts: 4, shaded: 5 });
    expect(result).toEqual({ ok: false, message: '涂色的份数不能超过总份数' });
  });
});
