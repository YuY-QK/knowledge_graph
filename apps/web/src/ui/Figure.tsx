import type { VisualSpec } from '@kg/core';
import { drawVisual, type Shape, type Tone } from '@kg/templates';
import { Notice } from './Notice.tsx';
import { readFraction, splitFractions, type TextPart } from './RichText.tsx';

const FILL: Record<Tone, string> = { primary: 'var(--primary)', accent: 'var(--accent)', empty: 'var(--soft)', line: 'none' };
/** 涂色的格子用白细线分开相邻的份，空格子和框线用深一些的线画出轮廓 */
const STROKE: Record<Tone, string> = { primary: 'var(--paper)', accent: 'var(--paper)', empty: 'var(--field-line)', line: 'var(--field-line)' };

const style = (tone: Tone) => ({ fill: FILL[tone], stroke: STROKE[tone], strokeWidth: 1.5 });

/** SVG 里量不了字，按字号 16 估算宽度 */
const textWidth = (text: string) => [...text].reduce((sum, c) => sum + (c === ' ' ? 5 : c.charCodeAt(0) < 256 ? 9.5 : 16), 0);
const partWidth = (part: TextPart) =>
  typeof part === 'string' ? textWidth(part) : Math.max(textWidth(part.top), textWidth(part.bottom)) + 8;

/** y 是整行的垂直中心，分数上下叠着画 */
function Label({ x, y, text, align }: Extract<Shape, { kind: 'text' }>) {
  const parts = splitFractions(text);
  const width = parts.reduce((sum, part) => sum + partWidth(part), 0);
  let left = align === 'start' ? x : align === 'end' ? x - width : x - width / 2;
  const line = (value: string, cx: number, cy: number) => (
    <text x={cx} y={cy} text-anchor="middle" dominant-baseline="central" xml:space="preserve">
      {value}
    </text>
  );
  return (
    <g class="figure-text" aria-label={parts.map((p) => (typeof p === 'string' ? p : readFraction(p))).join('')}>
      {parts.map((part, i) => {
        const size = partWidth(part);
        const cx = left + size / 2;
        left += size;
        if (typeof part === 'string') return <g key={i}>{line(part, cx, y)}</g>;
        return (
          <g key={i} class="figure-fraction">
            {line(part.top === '?' ? '?' : part.top, cx, y - 9)}
            <line x1={cx - size / 2 + 2} x2={cx + size / 2 - 2} y1={y} y2={y} />
            {line(part.bottom, cx, y + 10)}
          </g>
        );
      })}
    </g>
  );
}

function draw(shape: Shape, key: number) {
  switch (shape.kind) {
    case 'circle':
      return <circle key={key} cx={shape.x} cy={shape.y} r={shape.r} style={style(shape.tone)} />;
    case 'rect':
      return <rect key={key} x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={shape.radius} style={style(shape.tone)} />;
    case 'path':
      return <path key={key} d={shape.d} style={style(shape.tone)} />;
    case 'text':
      return <Label key={key} {...shape} />;
  }
}

/** 插图。画不出来时说明原因 */
export function Figure({ spec }: { spec: VisualSpec }) {
  const result = drawVisual(spec);
  if (!result.ok) return <Notice tone="bad" title="插图画不出来">{result.message}</Notice>;
  const { width, height, label, shapes } = result.drawing;
  return (
    <svg class="figure" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={label}>
      {shapes.map(draw)}
    </svg>
  );
}
