import type { Point, StarMapLayout } from '@kg/core';

/** 枝条两头离星星中心的距离 */
const GAP = 23;

/** 从下面的前置连到上面的后续，经过的通道点上保持竖直，接起来是光滑的 */
function curve(points: Point[]): string {
  const last = points.length - 1;
  return points
    .map((to, i) => {
      if (i === 0) return `M${to.x} ${to.y - GAP}`;
      const from = points[i - 1]!;
      const start = i === 1 ? from.y - GAP : from.y;
      const end = i === last ? to.y + GAP : to.y;
      const middle = (start + end) / 2;
      return `C${from.x} ${middle} ${to.x} ${middle} ${to.x} ${end}`;
    })
    .join('');
}

interface Props {
  branches: StarMapLayout['branches'];
  lit: (id: string) => boolean;
  /** 根源路径上的枝条，键是“前置>后续” */
  path: ReadonlySet<string>;
  justLit: string | null;
}

export function Branches({ branches, lit, path, justLit }: Props) {
  return (
    <g class="branches" aria-hidden="true">
      {branches.map(({ from, to, points }) => {
        const key = `${from}>${to}`;
        const grow = justLit === from || justLit === to;
        const names = ['branch', lit(from) && lit(to) && 'on', path.has(key) && 'on-path', grow && 'grow'];
        return <path key={key} data-branch={key} class={names.filter(Boolean).join(' ')} d={curve(points)} pathLength={grow ? 1 : undefined} />;
      })}
    </g>
  );
}
