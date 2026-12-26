import { bookOrder, currentTasks, type BookProgress, type Family, type Graph, type KidView, type StarMapLayout } from '@kg/core';
import { useEffect } from 'preact/hooks';
import { Icon } from '../../ui/index.ts';
import { isToday } from '../../usecases/family/store.ts';
import type { Dispatch, MapView, StarFilter } from '../app/state.ts';
import { changeSettings } from '../common/settings.ts';
import { Books } from './Books.tsx';
import { RelatedMap } from './RelatedMap.tsx';
import { StarGrid } from './StarGrid.tsx';
import { StarMap } from './StarMap.tsx';
import { starInfos } from './stars.ts';
import './map.css';

/** 点亮动画放完的时间 */
const LIT_MS = 1500;

interface Props {
  kid: string;
  /** 变了就回到打开时的视角 */
  visit: number;
  mapView: MapView;
  filter: StarFilter;
  /** 联想图正在看的主题 */
  theme: string | null;
  layout: StarMapLayout;
  graph: Graph;
  view: KidView;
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

const VIEWS = [
  { value: 'stars', label: '星图', icon: 'constellation' },
  { value: 'related', label: '联想', icon: 'related' },
  { value: 'grid', label: '列表', icon: 'grid' },
] as const;

/** 左边这一大块：上面选册，下面是星图、联想图或列表，右下角换着看 */
export function MapArea({ kid, visit, mapView, filter, theme, layout, graph, view, books, book, next, picked, family, selected, paths, justLit, mapOnly, dispatch }: Props) {
  const infos = starInfos({ kid, family, graph, view, next, selected, paths, justLit });
  // 有任务先看任务，没有就看下一颗；整册都点亮了，看最上面那颗
  const first = picked ? undefined : currentTasks(family, kid, isToday).find((task) => task.doneAt === null && graph.byId.get(task.node)?.hidden === false);
  const task = first && graph.byId.get(first.node);
  const target = task?.id ?? next ?? book.nodes.at(-1)?.id ?? graph.nodes[0]?.id;

  useEffect(() => {
    if (justLit === null) return;
    const timer = setTimeout(() => dispatch({ type: 'justLit', node: null }), LIT_MS);
    return () => clearTimeout(timer);
  }, [justLit]);

  const show = (to: MapView) => {
    dispatch({ type: 'showMap', view: to });
    // 只是记住上次怎么看的，存不上不影响使用
    changeSettings({ mapView: to }).catch(() => undefined);
  };
  const shared = {
    infos,
    target,
    resetKey: `${visit}/${kid}`,
    onOpen: (node: string) => dispatch({ type: 'openNode', node }),
    top: <Books books={books} current={book.order} onPick={(order) => dispatch({ type: 'pickBook', book: order })} />,
    tools: (
      <>
        <button type="button" class="map-only-toggle" onClick={() => dispatch({ type: 'toggleMapOnly' })}>
          {mapOnly ? '显示面板' : `只看${VIEWS.find(({ value }) => value === mapView)!.label}`}
        </button>
        <span class="view-switch" role="group" aria-label="怎么看">
          {VIEWS.map(({ value, label, icon }) => (
            <button type="button" key={value} aria-pressed={value === mapView} onClick={() => show(value)}>
              <Icon name={icon} />
              {label}
            </button>
          ))}
        </span>
      </>
    ),
  };
  if (mapView === 'related') {
    const { target: _, top: __, ...rest } = shared;
    return <RelatedMap {...rest} graph={graph} family={family} selected={selected} theme={theme} onTheme={(to) => dispatch({ type: 'pickTheme', theme: to })} />;
  }
  return mapView === 'stars' ? (
    <StarMap {...shared} layout={layout} book={book.order} links={family.links} paths={paths} justLit={justLit} />
  ) : (
    <StarGrid {...shared} books={books} book={picked || !task ? book.order : bookOrder(task.book)} filter={filter} onFilter={(to) => dispatch({ type: 'showMap', view: 'grid', filter: to })} />
  );
}
