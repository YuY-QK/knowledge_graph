import { drawShape, everLit, type Constellation, type KidView } from '@kg/core';
import { starPath } from '../../ui/index.ts';
import './constellation.css';

const STAR = starPath(6.4);

/** 一个星座的图。连成了画出线来；没连成时只看得到点亮过的星星，和其余的位置 */
export function Art({ of: { nodes, shape, finished }, view, fresh = false }: { of: Constellation; view: Pick<KidView, 'star'>; fresh?: boolean }) {
  const { spots, lines } = drawShape(shape, nodes.length);
  return (
    <svg class={['art', finished && 'finished', fresh && 'fresh'].filter(Boolean).join(' ')} viewBox="-8 -8 116 116" aria-hidden="true">
      {finished && lines.map(([from, to]) => <line key={`${from}/${to}`} x1={spots[from]!.x} y1={spots[from]!.y} x2={spots[to]!.x} y2={spots[to]!.y} pathLength={1} />)}
      {spots.map(({ x, y, star }, i) =>
        star === null ? <circle key={i} cx={x} cy={y} r={1.8} /> : <path key={i} d={STAR} transform={`translate(${x} ${y})`} class={everLit(view, nodes[star]!.id) ? 'on' : undefined} />,
      )}
    </svg>
  );
}
