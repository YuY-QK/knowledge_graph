/** 五角星的轮廓，圆心在原点。outer 是角尖到圆心的距离 */
export function starPath(outer: number, inner = outer * 0.48): string {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${i ? 'L' : 'M'}${(r * Math.cos(angle)).toFixed(1)} ${(r * Math.sin(angle)).toFixed(1)}`;
  }).join('') + 'Z';
}
