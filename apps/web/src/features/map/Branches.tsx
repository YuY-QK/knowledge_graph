import type { Link, Point, StarMapLayout } from '@kg/core';

/** 枝条两头离星星中心的距离：上面是角尖，下面是凹进去的地方 */
const ABOVE = 29;
const BELOW = 19;
/** 跨过这么多行的枝条平时不画，点开它两头的星星才画：知识点多了，长长的一条条会盖过近处的 */
const FAR = 6;

/** 从下面的前置连到上面的后续。两头竖着接上星星，中间顺着前后两点的方向走，整条是一道平缓的弧 */
function curve(points: Point[]): string {
  const last = points.length - 1;
  const at = points.map(({ x, y }, i) => ({ x, y: i === 0 ? y - ABOVE : i === last ? y + BELOW : y }));
  /** 走到这一点时往哪个方向，长度是到下一点的三分之一左右 */
  const lean = (i: number) => {
    const [a, b] = [at[Math.max(0, i - 1)]!, at[Math.min(last, i + 1)]!];
    return i === 0 || i === last ? { x: 0, y: (b.y - a.y) * 0.42 } : { x: (b.x - a.x) / 6, y: (b.y - a.y) / 6 };
  };
  return at
    .map((to, i) => {
      if (i === 0) return `M${to.x} ${to.y}`;
      const [from, out, into] = [at[i - 1]!, lean(i - 1), lean(i)];
      const round = (value: number) => Math.round(value * 10) / 10;
      return `C${round(from.x + out.x)} ${round(from.y + out.y)} ${round(to.x - into.x)} ${round(to.y - into.y)} ${to.x} ${to.y}`;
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
