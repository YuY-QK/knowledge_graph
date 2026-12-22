import { currentTasks, type Family, type Graph, type KidView, type StarMapLayout } from '@kg/core';
import { useEffect } from 'preact/hooks';
import { Button, IconButton } from '../../ui/index.ts';
import { isToday } from '../../usecases/family/store.ts';
import { bookName } from '../common/describe.ts';
import type { Dispatch } from '../app/state.ts';
import { Branches } from './Branches.tsx';
import { Star } from './Star.tsx';
import { useViewport } from './useViewport.ts';
import './map.css';

/** 点亮动画放完的时间 */
const LIT_MS = 1500;

interface Props {
  kid: string;
  /** 变了就回到打开时的视角 */
  visit: number;
  layout: StarMapLayout;
  graph: Graph;
  view: KidView;
  family: Family;
  selected: string | null;
  /** 要标出来的根源路径，每条从出错的知识点往回走 */
  paths: string[][];
  justLit: string | null;
  mapOnly: boolean;
  dispatch: Dispatch;
}

/** 最近学过或做通过的那颗星 */
function recentlyLearned(family: Family, kid: string, shown: StarMapLayout['stars']): string | undefined {
  let best: { node: string; at: number } | undefined;
  for (const { kid: owner, node, at, effect } of family.events) {
    if (owner !== kid || !shown.has(node) || effect.type === 'none' || (effect.type === 'set' && !effect.learned)) continue;
    if (!best || at > best.at) best = { node, at };
  }
  return best?.node;
}

export function StarMap({ kid, visit, layout, graph, view, family, selected, paths, justLit, mapOnly, dispatch }: Props) {
  const tasks = new Set(currentTasks(family, kid, isToday).filter((task) => task.doneAt === null).map((task) => task.node));
  const target = [...tasks].find((id) => layout.stars.has(id)) ?? recentlyLearned(family, kid, layout.stars) ?? view.visible[0];
  const viewport = useViewport({
    content: layout,
    resetKey: `${visit}/${kid}`,
    target: layout.stars.get(target ?? ''),
    selected: layout.stars.get(selected ?? ''),
  });

  useEffect(() => {
    if (justLit === null) return;
    const timer = setTimeout(() => dispatch({ type: 'justLit', node: null }), LIT_MS);
    return () => clearTimeout(timer);
  }, [justLit]);

  const onPath = new Set(paths.flat());
  const branchPath = new Set(paths.flatMap((path) => path.slice(1).map((from, i) => `${from}>${path[i]}`)));
  const lit = (id: string) => view.star(id).state === 'lit';
  const open = (node: string) => dispatch({ type: 'openNode', node });

  return (
    <div class="star-map">
      <svg ref={viewport.svg} {...viewport.handlers} role="group" aria-label="星图">
        <defs>
          <radialGradient id="star-halo">
            <stop offset="45%" stop-color="var(--star)" stop-opacity={0.75} />
            <stop offset="100%" stop-color="var(--star)" stop-opacity={0} />
          </radialGradient>
        </defs>
        <g ref={viewport.group} data-map-view>
          {layout.bands.map((band, i) => (
            <g class="band" key={`${band.grade}-${band.term}`}>
              {i > 0 && <line x1={14} x2={layout.width - 10} y1={band.bottom} y2={band.bottom} />}
              <text x={14} y={band.labelY + 5}>
                {bookName(band)}
              </text>
            </g>
          ))}
          <Branches branches={layout.branches} lit={lit} path={branchPath} justLit={justLit} />
          {view.visible.map((id) => {
            const at = layout.stars.get(id)!;
            return (
              <Star
                key={id}
                id={id}
                title={graph.byId.get(id)!.title}
                at={at}
                star={view.star(id)}
                task={tasks.has(id)}
                mistakes={view.openMistakes(id)}
                selected={selected === id}
                onPath={onPath.has(id)}
                justLit={justLit === id}
                onOpen={() => open(id)}
                onActivate={() => viewport.wasDragged() || open(id)}
                // 只有键盘选到看不见的星星时才移过去
                onFocus={(element) => element.matches(':focus-visible') && viewport.reveal(at)}
              />
            );
          })}
        </g>
      </svg>
      <div class="map-tools">
        <span class="map-only-toggle">
          <Button variant="soft" onClick={() => dispatch({ type: 'toggleMapOnly' })}>
            {mapOnly ? '显示面板' : '只看星图'}
          </Button>
        </span>
        <IconButton label="缩小" onClick={() => viewport.zoom(0.8)}>
          −
        </IconButton>
        <IconButton label="放大" onClick={() => viewport.zoom(1.25)}>
          +
        </IconButton>
        <Button variant="soft" onClick={viewport.fit}>
          全图
        </Button>
      </div>
    </div>
  );
}
