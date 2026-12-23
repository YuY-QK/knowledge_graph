import { bookList, bookOrder, currentBook, layoutStarMap, nextStar, type Family, type Graph, type Kid } from '@kg/core';
import { useEffect, useMemo, useReducer, useState } from 'preact/hooks';
import { waitingFor } from '../../usecases/family/explain.ts';
import { kidView } from '../../usecases/family/store.ts';
import { KidHome } from '../kid/KidHome.tsx';
import { NodeCard } from '../kid/NodeCard.tsx';
import { changeSettings, loadSettings, settings } from '../common/settings.ts';
import { MapArea } from '../map/MapArea.tsx';
import { Sky } from '../map/Sky.tsx';
import { AssignButtons } from '../parent/AssignButtons.tsx';
import { CardActions, LearnedButton } from '../parent/CardActions.tsx';
import { ParentPanel } from '../parent/ParentPanel.tsx';
import { Banners } from './Banners.tsx';
import { Overlays } from './Overlays.tsx';
import { Failed, Loading, Welcome } from './StartScreens.tsx';
import { initialState, reducer, type AppState, type Dispatch, type Step } from './state.ts';
import { TopBar } from './TopBar.tsx';
import { useAutoLock } from './useAutoLock.ts';
import { useFamily, useMinuteTick } from './useFamily.ts';
import './app.css';

export function App() {
  const family = useFamily();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [notRemembered, setNotRemembered] = useState(false);
  useMinuteTick();

  // 每次打开都从上次的孩子开始，不进家长模式
  useEffect(() => {
    void loadSettings().then(({ lastKid, mapView }) => {
      if (mapView) dispatch({ type: 'showMap', view: mapView });
      dispatch({ type: 'switchUser', user: { role: 'kid', kid: lastKid ?? '' } });
    });
  }, []);

  const kids = family.status === 'ready' ? family.family.kids : [];
  const parent = state.user?.role === 'parent' ? state.user : null;
  const kid = kids.find((one) => one.id === state.user?.kid) ?? kids[0];
  // 家长页面不用大字
  const young = !parent && kid !== undefined && kid.grade <= 2;

  useEffect(() => {
    document.documentElement.classList.toggle('young', young);
    return () => document.documentElement.classList.remove('young');
  }, [young]);

  // 自动上锁，回到上次用的孩子
  useAutoLock(parent !== null, () => dispatch({ type: 'switchUser', user: { role: 'kid', kid: settings().lastKid ?? '' } }));

  const enterKid = (id: string) => {
    dispatch({ type: 'switchUser', user: { role: 'kid', kid: id } });
    changeSettings({ lastKid: id }).then(
      () => setNotRemembered(false),
      () => setNotRemembered(true),
    );
  };
  const pick = (id: string) => (!parent && id === kid?.id ? dispatch({ type: 'goHome' }) : enterKid(id));

  if (family.status === 'failed') return <Failed />;
  if (family.status === 'loading' || state.user === null) return <Loading />;
  const banners = (
    <Banners busy={state.overlay.type !== 'none'} unreadable={family.family.unreadable} notRemembered={notRemembered} />
  );
  const openPin = (then: 'parent' | 'addKid') => dispatch({ type: 'openOverlay', overlay: { type: 'pin', then } });
  const addFirstKid = () =>
    family.family.lock ? dispatch({ type: 'openOverlay', overlay: { type: 'kidProfile' } }) : openPin('addKid');
  return (
    <>
      {kid ? (
        <div class={state.mapOnly ? 'app map-only' : 'app'}>
          <Sky />
          <TopBar
            kids={kids}
            current={parent ? null : kid.id}
            waiting={kids.reduce((sum, one) => sum + waitingFor(family.family, family.graph, one.id).length, 0)}
            onPick={pick}
            onParent={() => (parent ? dispatch({ type: 'goHome' }) : openPin('parent'))}
          />
          <Main kid={kid} family={family.family} graph={family.graph} state={state} dispatch={dispatch} banners={banners} />
        </div>
      ) : (
        <Welcome banner={banners} onAdd={addFirstKid} />
      )}
      {/* 位置固定：添加第一个孩子时画面换了，弹层不能跟着重来 */}
      <Overlays state={state} family={family.family} graph={family.graph} dispatch={dispatch} enterKid={enterKid} />
    </>
  );
}

interface MainProps {
  kid: Kid;
  family: Family;
  graph: Graph;
  state: AppState;
  dispatch: Dispatch;
  banners: preact.ComponentChildren;
}

function Main({ kid, family, graph, state, dispatch, banners }: MainProps) {
  const view = kidView(kid);
  const books = bookList(graph, view);
  const book = books.find(({ order }) => order === state.book) ?? currentBook(books, graph, kid.grade);
  // 每一册都画全：只画一部分时，会以为别的册就那么几颗
  const shown = useMemo(() => graph.nodes.map(({ id }) => id), [graph]);
  const layout = useMemo(() => layoutStarMap(graph, shown), [graph]);
  // 正在看的知识点可能刚被藏起来
  const selected = state.panel.view === 'node' && shown.includes(state.panel.node) ? state.panel.node : null;
  const paths = selected !== null && state.rootsOf === selected ? view.roots(selected).map((root) => root.path) : [];

  const parent = state.user?.role === 'parent' ? state.user : null;
  const node = selected === null ? undefined : graph.byId.get(selected)!;
  const showRoots = selected !== null && state.rootsOf === selected;
  const card = node && (
    <NodeCard
      key={`${parent ? 'parent' : 'kid'}/${kid.id}/${node.id}`}
      kid={kid}
      family={family}
      graph={graph}
      view={view}
      shown={shown}
      next={nextStar(books.find(({ order }) => order === bookOrder(node.book))!, view)}
      node={node}
      step={state.panel.view === 'node' ? state.panel.step : null}
      showRoots={showRoots}
      dispatch={dispatch}
      {...(parent && {
        parent: {
          head: <LearnedButton kid={kid} view={view} node={node} />,
          actions: (step: Step) => <CardActions step={step} kid={kid} family={family} view={view} node={node} showRoots={showRoots} dispatch={dispatch} />,
          rootActions: (root: string) => <AssignButtons kid={kid.id} node={graph.byId.get(root)!} family={family} />,
        },
      })}
    />
  );

  return (
    <main class="app-main">
      <div class="map-area">
        <MapArea
          kid={kid.id}
          visit={state.visit}
          mapView={state.mapView}
          filter={state.filter}
          layout={layout}
          graph={graph}
          view={view}
          books={books}
          book={book}
          next={nextStar(book, view)?.id}
          picked={state.book !== null}
          family={family}
          selected={selected}
          paths={paths}
          justLit={state.overlay.type === 'none' ? state.justLit : null}
          mapOnly={state.mapOnly}
          dispatch={dispatch}
        />
        {banners}
      </div>
      <section class="panel" aria-label="内容">
        {parent ? (
          <ParentPanel kid={kid} family={family} graph={graph} view={view} tab={parent.tab} mistakeFor={state.mistakeFor} dispatch={dispatch} card={card} />
        ) : (
          (card ?? <KidHome key={kid.id} kid={kid} family={family} graph={graph} view={view} books={books} book={book} next={nextStar(book, view)} tab={state.kidTab} dispatch={dispatch} />)
        )}
      </section>
    </main>
  );
}
