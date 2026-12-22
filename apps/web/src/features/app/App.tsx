import { layoutStarMap, type Family, type Graph, type Kid } from '@kg/core';
import { useEffect, useMemo, useReducer, useState } from 'preact/hooks';
import { loadDeviceSettings, saveDeviceSettings } from '../../usecases/family/device.ts';
import { kidView } from '../../usecases/family/store.ts';
import { KidHome } from '../kid/KidHome.tsx';
import { NodeCard } from '../kid/NodeCard.tsx';
import { StarMap } from '../map/StarMap.tsx';
import { Banners } from './Banners.tsx';
import { Overlays } from './Overlays.tsx';
import { Failed, Loading, Welcome } from './StartScreens.tsx';
import { initialState, reducer, type AppState, type Dispatch } from './state.ts';
import { TopBar } from './TopBar.tsx';
import { useFamily, useMinuteTick } from './useFamily.ts';
import './app.css';

/** 上次是哪个孩子；读不到时当作没有，本地库坏了另有提示 */
const lastKid = () => loadDeviceSettings().then((settings) => settings.lastKid ?? '', () => '');

export function App() {
  const family = useFamily();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [notRemembered, setNotRemembered] = useState(false);
  useMinuteTick();

  // 每次打开都从上次的孩子开始，不进家长模式
  useEffect(() => {
    void lastKid().then((kid) => dispatch({ type: 'switchUser', user: { role: 'kid', kid } }));
  }, []);

  const kids = family.status === 'ready' ? family.family.kids : [];
  const wanted = state.user?.role === 'kid' ? state.user.kid : undefined;
  const kid = kids.find((one) => one.id === wanted) ?? kids[0];
  const young = kid !== undefined && kid.grade <= 2;

  useEffect(() => {
    document.documentElement.classList.toggle('young', young);
    return () => document.documentElement.classList.remove('young');
  }, [young]);

  const pick = (id: string) => {
    if (id === kid?.id) return dispatch({ type: 'goHome' });
    dispatch({ type: 'switchUser', user: { role: 'kid', kid: id } });
    loadDeviceSettings()
      .then((settings) => saveDeviceSettings({ ...settings, lastKid: id }))
      .then(() => setNotRemembered(false), () => setNotRemembered(true));
  };

  if (family.status === 'failed') return <Failed />;
  if (family.status === 'loading' || state.user === null) return <Loading />;
  const overlays = <Overlays overlay={state.overlay} dispatch={dispatch} />;
  const banners = (
    <Banners busy={state.overlay.type !== 'none'} unreadable={family.family.unreadable} notRemembered={notRemembered} />
  );
  if (!kid) {
    return (
      <>
        <Welcome banner={banners} />
        {overlays}
      </>
    );
  }
  return (
    <div class={state.mapOnly ? 'app map-only' : 'app'}>
      <TopBar kids={kids} current={kid.id} onPick={pick} />
      <Main kid={kid} family={family.family} graph={family.graph} state={state} dispatch={dispatch} banners={banners} />
      {overlays}
    </div>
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
  const layout = useMemo(() => layoutStarMap(graph, view.visible), [graph, view.visible.join()]);
  // 换了孩子后，上一个孩子看着的知识点可能不在这张星图上
  const selected = state.panel.view === 'node' && view.visible.includes(state.panel.node) ? state.panel.node : null;
  const paths = selected !== null && state.rootsOf === selected ? view.roots(selected).map((root) => root.path) : [];

  return (
    <main class="app-main">
      <div class="map-area">
        <StarMap
          kid={kid.id}
          layout={layout}
          graph={graph}
          view={view}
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
        {selected === null ? (
          <KidHome key={kid.id} kid={kid} family={family} graph={graph} view={view} dispatch={dispatch} />
        ) : (
          <NodeCard
            key={`${kid.id}/${selected}`}
            kid={kid}
            family={family}
            graph={graph}
            view={view}
            node={graph.byId.get(selected)!}
            showRoots={state.rootsOf === selected}
            dispatch={dispatch}
          />
        )}
      </section>
    </main>
  );
}
