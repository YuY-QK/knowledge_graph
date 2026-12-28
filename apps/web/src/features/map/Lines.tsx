import type { Link, MapTheme, Point, RelatedKind, StarMapLayout } from '@kg/core';

/** 线两头离星星中心的距离 */
const NEAR = 27;

/** 从一颗连到另一颗，微微弯一点；太近就不画 */
function curve(a: Point, b: Point, bend = 0.07): string {
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  if (far < NEAR * 2 + 6) return '';
  const [ux, uy] = [(b.x - a.x) / far, (b.y - a.y) / far];
  const side = Math.min(70, far * bend);
  const at = (value: number) => Math.round(value * 10) / 10;
  const [cx, cy] = [(a.x + b.x) / 2 - uy * side, (a.y + b.y) / 2 + ux * side];
  return `M${at(a.x + ux * NEAR)} ${at(a.y + uy * NEAR)}Q${at(cx)} ${at(cy)} ${at(b.x - ux * NEAR)} ${at(b.y - uy * NEAR)}`;
}

/** 从主题名连到这一团里最先学的几颗，从名字的边上开始 */
export function Spokes({ theme, stars }: { theme: MapTheme; stars: ReadonlyMap<string, Point> }) {
  const { at, roots } = theme;
  return (
    <>
      {roots.map((id) => {
        const to = stars.get(id)!;
        const [dx, dy] = [to.x - at.x, to.y - at.y];
        const far = Math.hypot(dx, dy);
        const start = Math.min(0.8, 30 / far);
        const end = 1 - Math.min(0.2, NEAR / far);
        return <path key={id} class="spoke" d={`M${Math.round(at.x + dx * start)} ${Math.round(at.y + dy * start)}L${Math.round(at.x + dx * end)} ${Math.round(at.y + dy * end)}`} />;
      })}
    </>
  );
}

interface Props {
  layout: StarMapLayout;
  lit: (id: string) => boolean;
  /** 根源路径上的，键是“前置>后续” */
  path: ReadonlySet<string>;
  justLit: string | null;
}

/** 从要先会的连到后学的。连到别的一团去的平时很淡；还有没有先后、只是有关系的，画成点线 */
export function Lines({ layout: { branches, kin, again, stars }, lit, path, justLit }: Props) {
  return (
    <g class="branches" aria-hidden="true">
      {[...kin, ...again].map(({ from, to }) => (
        <path key={`${from}~${to}`} class="branch kin" d={curve(stars.get(from)!, stars.get(to)!)} />
      ))}
      {branches.map(({ from, to, across }) => {
        const key = `${from}>${to}`;
        const grow = justLit === from || justLit === to;
        const names = ['branch', across && 'across', lit(from) && lit(to) && 'on', path.has(key) && 'on-path', grow && 'grow'];
        return <path key={key} data-branch={key} class={names.filter(Boolean).join(' ')} d={curve(stars.get(from)!, stars.get(to)!)} pathLength={grow ? 1 : undefined} />;
      })}
    </g>
  );
}

/** 家长连的：画成虚线 */
export function Links({ links, stars }: { links: readonly Link[]; stars: ReadonlyMap<string, Point> }) {
  return (
    <g class="links-on-map" aria-hidden="true">
      {links.map(({ id, from, to }) => {
        const [a, b] = [stars.get(from), stars.get(to)];
        return a && b && <path key={id} data-link={id} d={curve(a, b, 0.14)} />;
      })}
    </g>
  );
}

/** 点开一颗星时，从它连到每一颗有关系的 */
export function FocusLines({ from, related, stars }: { from: string; related: ReadonlyMap<string, RelatedKind>; stars: ReadonlyMap<string, Point> }) {
  const a = stars.get(from)!;
  return (
    <g class="focus-lines" aria-hidden="true">
      {[...related].map(([id, kind]) => (
        <path key={`${from}/${id}`} class={`tone-${kind}`} pathLength={1} d={kind === 'before' ? curve(stars.get(id)!, a) : curve(a, stars.get(id)!)} />
      ))}
    </g>
  );
}
