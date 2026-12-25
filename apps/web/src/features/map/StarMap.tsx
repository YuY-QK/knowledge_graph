import { bookOrder, type Link, type StarMapLayout } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { Icon, IconButton } from '../../ui/index.ts';
import { bookName } from '../common/describe.ts';
import { Branches, Links } from './Branches.tsx';
import { Star } from './Star.tsx';
import type { StarInfo } from './stars.ts';
import { useViewport } from './useViewport.ts';

interface Props {
  infos: readonly StarInfo[];
  layout: StarMapLayout;
  /** 打开时对准哪一颗 */
  target: string | undefined;
  /** 变了就回到打开时的视角 */
  resetKey: string;
  /** 正在看的那一册 */
  book: number;
  links: readonly Link[];
  /** 要标出来的根源路径，每条从出错的知识点往回走 */
  paths: string[][];
  justLit: string | null;
  onOpen: (node: string) => void;
  /** 上面的一排册名 */
  top: ComponentChildren;
  /** 右下角除了缩放以外的按钮 */
  tools: ComponentChildren;
}

export function StarMap({ infos, layout, target, resetKey, book, links, paths, justLit, onOpen, top, tools }: Props) {
  const selected = infos.find((info) => info.selected)?.node.id ?? null;
  const viewport = useViewport({
    content: layout,
    resetKey,
    target: layout.stars.get(target ?? ''),
    selected: layout.stars.get(selected ?? ''),
  });

  useEffect(() => {
    const at = layout.stars.get(justLit ?? '');
    if (at) viewport.reveal(at);
  }, [justLit]);

  const branchPath = new Set(paths.flatMap((path) => path.slice(1).map((from, i) => `${from}>${path[i]}`)));
  const lit = new Set(infos.filter(({ star }) => star.state === 'lit').map(({ node }) => node.id));

  return (
    <div class="star-map">
      {top}
      <svg class="stars" ref={viewport.svg} {...viewport.handlers} role="group" aria-label="星图">
        <defs>
          <radialGradient id="star-halo">
            <stop offset="35%" stop-color="var(--star)" stop-opacity={0.75} />
            <stop offset="100%" stop-color="var(--star)" stop-opacity={0} />
          </radialGradient>
          <linearGradient id="star-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--star-glow)" />
            <stop offset="70%" stop-color="var(--star-2)" />
          </linearGradient>
        </defs>
        <g ref={viewport.bands} aria-hidden="true">
          {layout.bands.map((band, i) => {
            const name = bookName(band);
            return (
              <g class={bookOrder(band) === book ? 'band now' : 'band'} key={`${band.grade}-${band.term}`}>
                <rect class="zone" width="105%" />
                <line class={i === 0 ? 'none' : band.term === 1 ? 'grade' : ''} x2="105%" />
                <g class="band-name">
                  <rect y={-13} width={name.length * 13 + 22} height={26} rx={8} />
                  <text x={11} y={4.5}>
                    {name}
                  </text>
                </g>
              </g>
            );
          })}
        </g>
        <g ref={viewport.group} data-map-view>
          <Links links={links} stars={layout.stars} />
          <Branches branches={layout.branches} lit={(id) => lit.has(id)} path={branchPath} justLit={justLit} selected={selected} />
          {infos.map((info) => {
            const { id } = info.node;
            const at = layout.stars.get(id)!;
            return (
              <Star
                key={id}
                info={info}
                at={at}
                onOpen={() => onOpen(id)}
                onActivate={() => viewport.canOpen() && onOpen(id)}
                // 只有键盘选到看不见的星星时才移过去
                onFocus={(element) => element.matches(':focus-visible') && viewport.reveal(at)}
              />
            );
          })}
        </g>
      </svg>
      <p class="far-hint">点哪里，就放大哪里</p>
      <div class="map-tools">
        {tools}
        <IconButton label="缩小" onClick={() => viewport.zoom(0.8)}>
          <Icon name="minus" />
        </IconButton>
        <IconButton label="放大" onClick={() => viewport.zoom(1.25)}>
          <Icon name="plus" />
        </IconButton>
        <button type="button" onClick={viewport.fit}>
          全图
        </button>
      </div>
    </div>
  );
}
