import { bookList, bookOrder, currentBook, nextStar, type Family, type Graph, type Kid, type Subject } from '@kg/core';
import { useEffect, useMemo, useReducer, useState } from 'preact/hooks';
import { waitingFor } from '../../usecases/family/explain.ts';
import { chooseSubject, kidView, setSubjects, subjectFor, viewSubject } from '../../usecases/family/store.ts';
import { startSync, syncPossible, syncState } from '../../usecases/family/sync.ts';
import { KidHome } from '../kid/KidHome.tsx';
import { NodeCard } from '../kid/NodeCard.tsx';
import { changeSettings, loadSettings, settings } from '../common/settings.ts';
import { MapArea } from '../map/MapArea.tsx';
import { Sky } from '../map/Sky.tsx';
import { AssignButtons } from '../parent/AssignButtons.tsx';
import { CardActions, LearnedButton } from '../parent/CardActions.tsx';
import { ParentPanel } from '../parent/ParentPanel.tsx';
import { RoutePage } from '../route/RoutePage.tsx';
import { Banners } from './Banners.tsx';
import { Overlays } from './Overlays.tsx';
import { Failed, Loading, Locked, Welcome } from './StartScreens.tsx';
import { initialState, reducer, type AppState, type Dispatch, type Step } from './state.ts';
import { TopBar } from './TopBar.tsx';
import { useAutoLock } from './useAutoLock.ts';
import { useFamily, useMinuteTick } from './useFamily.ts';
import { useFrontDoor } from './useFrontDoor.ts';
import './app.css';

export function App() {
  const family = useFamily();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [notRemembered, setNotRemembered] = useState(false);
  // 每个孩子选的学科在 store 里也记着一份，kidView 用；这里的用来让页面跟着换
  const [, setChosen] = useState<Readonly<Record<string, Subject>>>({});
  useMinuteTick();
  useEffect(() => void startSync(), []);

  // 每次打开都从上次的孩子和他上次的学科开始，不进家长模式
  useEffect(() => {
    void loadSettings().then(({ lastKid, mapView, subjects }) => {
      setSubjects(subjects ?? {});
      setChosen(subjects ?? {});
      // “联想”并进了星图
      if (mapView) dispatch({ type: 'showMap', view: mapView === 'grid' ? 'grid' : 'stars' });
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
  const pick = (id: string) => (!parent && id === kid?.id ? dispatch({ type: 'goRoute' }) : enterKid(id));
  const switchSubject = (id: string, subject: Subject) => {
    const all = chooseSubject(id, subject);
    setChosen(all);
    dispatch({ type: 'switchSubject' });
    changeSettings({ subjects: { ...all } }).then(
      () => setNotRemembered(false),
      () => setNotRemembered(true),
    );
  };

  const door = useFrontDoor(family.status === 'ready' && kids.length === 0);
  if (family.status === 'failed') return <Failed />;
  if (family.status === 'loading' || state.user === null || door === 'asking') return <Loading />;
  const banners = (
    <Banners busy={state.overlay.type !== 'none'} unreadable={family.family.unreadable} notRemembered={notRemembered} />
  );
  const openSync = () => dispatch({ type: 'openOverlay', overlay: { type: 'sync' } });
  const openPin = (then: 'parent' | 'addKid') => dispatch({ type: 'openOverlay', overlay: { type: 'pin', then } });
  const addFirstKid = () =>
    family.family.lock ? dispatch({ type: 'openOverlay', overlay: { type: 'kidProfile' } }) : openPin('addKid');
  // 页面只看正在看的这个孩子选的学科；还没有孩子时看全部
  const subject = kid ? subjectFor(kid.id) : 'math';
  const shown = kid ? viewSubject(subject) : family;
  return (
    <>
      {kid ? (
        <div class={state.mapOnly ? 'app map-only' : 'app'}>
          <Sky />
          <TopBar
            kids={kids}
            current={parent ? null : kid.id}
            waiting={kids.reduce((sum, one) => sum + waitingFor(family.family, family.graph, one.id).length, 0)}
            subject={subject}
            onSubject={(next) => switchSubject(kid.id, next)}
            onPick={pick}
            onParent={() => (parent ? dispatch({ type: 'goHome' }) : openPin('parent'))}
          />
          <Main key={subject} kid={kid} family={shown.family} graph={shown.graph} state={state} dispatch={dispatch} banners={banners} />
        </div>
      ) : door === 'locked' ? (
        <Locked banner={banners} onSync={openSync} />
      ) : (
        <Welcome banner={banners} onAdd={addFirstKid} onRestore={() => dispatch({ type: 'openOverlay', overlay: { type: 'restore' } })} onSync={syncPossible && !syncState().on ? openSync : undefined} />
      )}
      {/* 位置固定：添加第一个孩子时画面换了，弹层不能跟着重来 */}
      <Overlays state={state} family={shown.family} graph={shown.graph} dispatch={dispatch} enterKid={enterKid} />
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
  const shown = useMemo(() => graph.nodes.map(({ id }) => id), [graph]);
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
      onRoute={state.onRoute}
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

  // 弹层开着时路线还在下面：做完关掉就看得到进度
  if (!parent && state.route) return <RoutePage key={kid.id} kid={kid} family={family} graph={graph} view={view} banners={banners} dispatch={dispatch} />;
  const full = parent?.tab === 'report' && !card;

  return (
    <main class={full ? 'app-main full' : 'app-main'}>
      <div class="map-area">
        {full ? null : <MapArea
          kid={kid.id}
          visit={state.visit}
          mapView={state.mapView}
          filter={state.filter}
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
        />}
        {!full && banners}
      </div>
      <section class="panel" aria-label="内容">
        {full && banners}
        {parent ? (
          <ParentPanel kid={kid} family={family} graph={graph} view={view} tab={parent.tab} mistakeFor={state.mistakeFor} dispatch={dispatch} card={card} />
        ) : (
          (card ?? <KidHome key={kid.id} kid={kid} family={family} graph={graph} view={view} books={books} book={book} next={nextStar(book, view)} tab={state.kidTab} dispatch={dispatch} />)
        )}
      </section>
    </main>
  );
}
