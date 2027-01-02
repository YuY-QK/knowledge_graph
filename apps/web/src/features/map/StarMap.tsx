import type { Link, MapTheme, Point, RelatedKind, StarMapLayout } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon, IconButton } from '../../ui/index.ts';
import { FocusLines, Lines, Links, Spokes } from './Lines.tsx';
import { Star } from './Star.tsx';
import { RELATED_NAME, type StarInfo } from './stars.ts';
import { areaTone, litCount, ThemeBar } from './ThemeBar.tsx';
import { useViewport, type Place } from './useViewport.ts';
import { crowdedThemes, edgeSigns, isFar, type Size, type View } from './view.ts';

interface Props {
  infos: readonly StarInfo[];
  layout: StarMapLayout;
  /** 打开时对准哪一颗 */
  target: string | undefined;
  /** 变了就回到打开时的视角 */
  resetKey: string;
  links: readonly Link[];
  /** 和正在看的那颗有关系的，和是什么关系 */
  related: ReadonlyMap<string, RelatedKind>;
  /** 要标出来的根源路径，每条从出错的知识点往回走 */
  paths: string[][];
  justLit: string | null;
  onOpen: (node: string) => void;
  /** 去看别的一团：开着的卡片要合上 */
  onLeave: () => void;
  /** 右下角除了缩放以外的按钮 */
  tools: ComponentChildren;
}

/** 手机上开着面板时星图只露出一小条，放不下指路牌和图例；卡片的“补”里也列着有关系的 */
const SHORT = 340;
const TONES = ['a', 'b', 'c', 'd', 'e'];
/** 停下来多久以后，上面那排才跟着换 */
const SETTLE_MS = 160;

/** 星图：讲同一件事的星星是一团，从主题名往外散开；团和团按关系的远近摆 */
export function StarMap({ infos, layout, target, resetKey, links, related, paths, justLit, onOpen, onLeave, tools }: Props) {
  const { stars, themes, themeOf } = layout;
  const selected = infos.find((info) => info.selected)?.node.id ?? null;
  const titles = useMemo(() => new Map(infos.map(({ node }) => [node.id, node.title])), [infos]);
  const [current, setCurrent] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const names = useRef<SVGGElement>(null);
  const signs = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>();
  const others = [...related.keys()].filter((id) => stars.has(id));

  const placeOf = (id: string | null | undefined): Place | undefined => {
    const at = stars.get(id ?? '');
    return at && { at, frame: themeOf.get(id!)!.box };
  };

  /** 画面中间是哪一团：在它范围里的先算，再比离名字多远 */
  const middleOf = ({ x, y, k }: View, size: Size): MapTheme | undefined => {
    const at = { x: (size.width / 2 - x) / k, y: ((size.height - 68) / 2 - y) / k };
    const far = ({ box, at: name }: MapTheme) =>
      Math.max(0, box.left - at.x, at.x - box.right, box.top - at.y, at.y - box.bottom) * 10 + Math.hypot(name.x - at.x, name.y - at.y);
    return [...themes].sort((a, b) => far(a) - far(b))[0];
  };

  const viewport = useViewport({
    content: layout,
    resetKey,
    target: placeOf(target),
    selected: placeOf(selected),
    onFarTap(at) {
      const near = [...themes].sort((a, b) => Math.hypot(a.at.x - at.x, a.at.y - at.y) - Math.hypot(b.at.x - at.x, b.at.y - at.y))[0];
      if (!near) return;
      setCurrent(near.name);
      viewport.show({ at, frame: near.box });
    },
    onView(view, size, { flying, moved }) {
      const far = isFar(view);
      if (far) {
        const crowded = crowdedThemes(themes.map((theme) => ({ at: theme.at, half: ([...theme.name].length * 22) / 2, count: theme.nodes.length })), view);
        themes.forEach((_, i) => names.current!.children[i]?.toggleAttribute('data-crowded', crowded.has(i)));
      }
      if (flying) return;
      const short = size.height < SHORT;
      root.current!.toggleAttribute('data-short', short);
      const from = stars.get(selected ?? '');
      const places = from && !far && !short ? edgeSigns(others.map((id) => stars.get(id)!), from, view, size) : [];
      others.forEach((_, i) => {
        const sign = signs.current?.children[i] as HTMLElement | undefined;
        if (!sign) return;
        const place = places[i];
        sign.hidden = !place;
        if (!place) return;
        sign.dataset['side'] = place.side;
        sign.style.transform = `translateY(${Math.round(place.y)}px)`;
        sign.style.setProperty('--turn', `${place.turn}deg`);
      });
      if (!moved) return;
      clearTimeout(settle.current);
      settle.current = setTimeout(() => setCurrent(far ? null : (middleOf(view, size)?.name ?? null)), SETTLE_MS);
    },
  });
  useEffect(() => () => clearTimeout(settle.current), []);

  // 打开时、点开一颗星时，上面那排跟到它那一团；合上卡片时画面没动，不用换
  useEffect(() => setCurrent(themeOf.get(selected ?? target ?? '')?.name ?? null), [resetKey]);
  useEffect(() => {
    if (selected !== null) setCurrent(themeOf.get(selected)?.name ?? null);
  }, [selected]);
  // 换了一颗看，画面没动时也要重摆边上的指路牌
  useLayoutEffect(() => void viewport.refresh(), [selected, others.join()]);

  useEffect(() => {
    const place = placeOf(justLit);
    if (place) viewport.reveal(place);
  }, [justLit]);

  const branchPath = new Set(paths.flatMap((path) => path.slice(1).map((from, i) => `${from}>${path[i]}`)));
  // 该复习的也是学会了的，一样亮着
  const litStars = new Set(infos.filter(({ star }) => star.state === 'lit' || star.state === 'dim').map(({ node }) => node.id));
  const lit = (id: string) => litStars.has(id);
  const kinds = [...new Set(related.values())];

  return (
    <div class="star-map" ref={root}>
      <ThemeBar
        themes={themes}
        current={current}
        lit={lit}
        onPick={(theme) => {
          if (selected !== null) onLeave();
          setCurrent(theme.name);
          viewport.show({ at: theme.at, frame: theme.box });
        }}
      />
      <svg class={selected === null ? 'stars' : 'stars focus'} ref={viewport.svg} {...viewport.handlers} role="group" aria-label="星图">
        <defs>
          <radialGradient id="star-halo">
            <stop offset="35%" stop-color="var(--star)" stop-opacity={0.75} />
            <stop offset="100%" stop-color="var(--star)" stop-opacity={0} />
          </radialGradient>
          <linearGradient id="star-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--star-glow)" />
            <stop offset="70%" stop-color="var(--star-2)" />
          </linearGradient>
          {TONES.map((tone) => (
            <radialGradient key={tone} id={`cloud-${tone}`} class={`tone-${tone}`}>
              <stop offset="0%" stop-color="var(--tone)" stop-opacity={0.26} />
              <stop offset="55%" stop-color="var(--tone)" stop-opacity={0.13} />
              <stop offset="100%" stop-color="var(--tone)" stop-opacity={0} />
            </radialGradient>
          ))}
        </defs>
        <g ref={viewport.group} data-map-view>
          <g class="clouds" aria-hidden="true">
            {themes.map((theme) => {
              const { box, name, area } = theme;
              return <ellipse key={name} cx={(box.left + box.right) / 2} cy={(box.top + box.bottom) / 2} rx={(box.right - box.left) * 0.66} ry={(box.bottom - box.top) * 0.68} fill={`url(#cloud-${TONES[area % 5]})`} />;
            })}
          </g>
          <g class="spokes" aria-hidden="true">
            {themes.map((theme) => (
              <g key={theme.name} class={areaTone(theme)}>
                <Spokes theme={theme} stars={stars} />
              </g>
            ))}
          </g>
          <Links links={links} stars={stars} />
          <Lines layout={layout} lit={lit} path={branchPath} justLit={justLit} />
          {selected !== null && stars.has(selected) && <FocusLines from={selected} related={related} stars={stars} />}
          {infos.map((info) => {
            const { id } = info.node;
            const at: Point = stars.get(id)!;
            return (
              <Star
                key={id}
                info={info}
                at={at}
                kind={related.get(id)}
                onOpen={() => onOpen(id)}
                onActivate={() => viewport.canOpen() && onOpen(id)}
                // 只有键盘选到看不见的星星时才移过去
                onFocus={(element) => element.matches(':focus-visible') && viewport.reveal(placeOf(id)!)}
              />
            );
          })}
          <g class="theme-names" ref={names} aria-hidden="true">
            {themes.map((theme) => (
              <g key={theme.name} class={`theme-name ${areaTone(theme)}`} data-theme={theme.name} transform={`translate(${theme.at.x} ${theme.at.y})`}>
                <g>
                  <text y={3}>{theme.name}</text>
                  <text class="count" y={21}>
                    {litCount(theme, lit)}/{theme.nodes.length}
                  </text>
                </g>
              </g>
            ))}
          </g>
        </g>
      </svg>
      {kinds.length > 0 && (
        <p class="map-legend">
          {(['before', 'after', 'again', 'mixed', 'linked'] as const).filter((kind) => kinds.includes(kind)).map((kind) => (
            <span key={kind} class={`tone-${kind}`}>
              <i aria-hidden="true" />
              {RELATED_NAME[kind]}
            </span>
          ))}
        </p>
      )}
      <div class="edge-signs" ref={signs}>
        {others.map((id) => {
          const kind = related.get(id)!;
          return (
            <button type="button" key={id} hidden class={`tone-${kind}`} aria-label={`${RELATED_NAME[kind]}：${titles.get(id)}`} onClick={() => onOpen(id)}>
              <span>
                <Icon name="go" />
                <b>{titles.get(id)}</b>
              </span>
            </button>
          );
        })}
      </div>
      <p class="far-hint">点哪里，就放大哪里</p>
      <div class="map-tools">
        {tools}
        <IconButton label="缩小" onClick={() => viewport.zoom(0.8)}>
          <Icon name="minus" />
        </IconButton>
        <IconButton label="放大" onClick={() => viewport.zoom(1.25)}>
          <Icon name="plus" />
        </IconButton>
        <button
          type="button"
          onClick={() => {
            setCurrent(null);
            viewport.fit();
          }}
        >
          全图
        </button>
      </div>
    </div>
  );
}
