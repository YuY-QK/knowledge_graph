import { currentTasks, waitingExplanations, type BookProgress, type Family, type Graph, type KidView, type StarMapLayout } from '@kg/core';
import { useEffect } from 'preact/hooks';
import { Icon, IconButton } from '../../ui/index.ts';
import { isToday } from '../../usecases/family/store.ts';
import { bookName } from '../common/describe.ts';
import type { Dispatch } from '../app/state.ts';
import { Books } from './Books.tsx';
import { Branches, Links } from './Branches.tsx';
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
  /** 画哪些知识点，按图谱顺序 */
  shown: readonly string[];
  books: readonly BookProgress[];
  /** 正在看的那一册，和其中下一颗要点亮的 */
  book: BookProgress;
  next: string | undefined;
  /** 这一册是孩子自己点的：对准这一册，不管任务在哪 */
  picked: boolean;
  family: Family;
  selected: string | null;
  /** 要标出来的根源路径，每条从出错的知识点往回走 */
  paths: string[][];
  justLit: string | null;
  mapOnly: boolean;
  dispatch: Dispatch;
}

export function StarMap({ kid, visit, layout, graph, view, shown, books, book, next, picked, family, selected, paths, justLit, mapOnly, dispatch }: Props) {
  const waiting = new Set(waitingExplanations(family, kid).map((one) => one.node));
  const tasks = new Set(currentTasks(family, kid, isToday).filter((task) => task.doneAt === null).map((task) => task.node));
  // 有任务先看任务，没有就看下一颗；整册都点亮了，看最上面那颗
  const task = picked ? undefined : [...tasks].find((id) => layout.stars.has(id));
  const target = task ?? next ?? book.nodes.at(-1)?.id ?? shown[0];
  const viewport = useViewport({
    content: layout,
    resetKey: `${visit}/${kid}`,
    target: layout.stars.get(target ?? ''),
    selected: layout.stars.get(selected ?? ''),
  });

  useEffect(() => {
    if (justLit === null) return;
    const at = layout.stars.get(justLit);
    if (at) viewport.reveal(at);
    const timer = setTimeout(() => dispatch({ type: 'justLit', node: null }), LIT_MS);
    return () => clearTimeout(timer);
  }, [justLit]);

  const onPath = new Set(paths.flat());
  const branchPath = new Set(paths.flatMap((path) => path.slice(1).map((from, i) => `${from}>${path[i]}`)));
  const lit = (id: string) => view.star(id).state === 'lit';
  const open = (node: string) => dispatch({ type: 'openNode', node });

  return (
    <div class="star-map">
      <Books books={books} current={book.order} onPick={(order) => dispatch({ type: 'pickBook', book: order })} />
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
        <g ref={viewport.group} data-map-view>
          {layout.bands.map((band, i) => (
            <g class="band" key={`${band.grade}-${band.term}`}>
              {i > 0 && <line x1={14} x2={layout.width - 10} y1={band.bottom} y2={band.bottom} />}
              <text x={14} y={band.labelY + 5}>
                {bookName(band)}
              </text>
            </g>
          ))}
          <Links links={family.links} stars={layout.stars} />
          <Branches branches={layout.branches} lit={lit} path={branchPath} justLit={justLit} selected={selected} />
          {shown.map((id) => {
            const at = layout.stars.get(id)!;
            return (
              <Star
                key={id}
                id={id}
                title={graph.byId.get(id)!.title}
                at={at}
                star={view.star(id)}
                task={tasks.has(id)}
                next={tasks.size === 0 && next === id}
                mistakes={view.openMistakes(id)}
                waiting={waiting.has(id)}
                selected={selected === id}
                onPath={onPath.has(id)}
                justLit={justLit === id}
                onOpen={() => open(id)}
                onActivate={() => viewport.canOpen() && open(id)}
                // 只有键盘选到看不见的星星时才移过去
                onFocus={(element) => element.matches(':focus-visible') && viewport.reveal(at)}
              />
            );
          })}
        </g>
      </svg>
      <p class="far-hint">点哪里，就放大哪里</p>
      <div class="map-tools">
        <button type="button" class="map-only-toggle" onClick={() => dispatch({ type: 'toggleMapOnly' })}>
          {mapOnly ? '显示面板' : '只看星图'}
        </button>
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
