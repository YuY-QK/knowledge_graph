import type { Link, Point, StarMapLayout } from '@kg/core';

/** 枝条两头离星星中心的距离 */
const GAP = 23;
/** 跨过这么多行的枝条平时不画，点开它两头的星星才画：知识点多了，长长的一条条会盖过近处的 */
const FAR = 6;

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
  /** 正在看的星星 */
  selected: string | null;
}

export function Branches({ branches, lit, path, justLit, selected }: Props) {
  return (
    <g class="branches" aria-hidden="true">
      {branches.map(({ from, to, points }) => {
        const key = `${from}>${to}`;
        const grow = justLit === from || justLit === to;
        const names = ['branch', lit(from) && lit(to) && 'on', path.has(key) && 'on-path', points.length > FAR && 'far', (selected === from || selected === to) && 'near', grow && 'grow'];
        return <path key={key} data-branch={key} class={names.filter(Boolean).join(' ')} d={curve(points)} pathLength={grow ? 1 : undefined} />;
      })}
    </g>
  );
}

/** 家长连的普通连线：画成虚线，向一边弯，不和枝条混在一起 */
export function Links({ links, stars }: { links: readonly Link[]; stars: ReadonlyMap<string, Point> }) {
  return (
    <g class="links-on-map" aria-hidden="true">
      {links.map(({ id, from, to }) => {
        const [a, b] = [stars.get(from), stars.get(to)];
        if (!a || !b) return null;
        const bend = Math.min(60, Math.hypot(b.x - a.x, b.y - a.y) / 3);
        const flat = Math.abs(a.y - b.y) < 40;
        const [cx, cy] = [(a.x + b.x) / 2 - (flat ? 0 : bend), (a.y + b.y) / 2 - (flat ? bend : 0)];
        return <path key={id} data-link={id} d={`M${a.x} ${a.y}Q${cx} ${cy} ${b.x} ${b.y}`} />;
      })}
    </g>
  );
}
