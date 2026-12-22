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
  // M x y L x y A r r 0 0 1 x y Z
  const n = shape.d.match(/-?[\d.]+/g)!.map(Number);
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
    expect([...visualTemplates.keys()]).toEqual(['dots', 'ten-frame', 'tens-and-ones', 'fraction-circle', 'fraction-bars']);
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

  it.each([0, 4, 9])('一捆和 %i 个', (ones) => {
    const drawing = draw({ type: 'tens-and-ones', ones });
    expect(of(drawing, 'rect')).toHaveLength(10);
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

  it.each([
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
