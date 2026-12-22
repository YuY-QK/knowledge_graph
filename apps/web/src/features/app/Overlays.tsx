import type { Family, Graph } from '@kg/core';
import { Explain } from '../explain/Explain.tsx';
import { KidProfile } from '../family/KidProfile.tsx';
import { Learned } from '../family/Learned.tsx';
import { PinSheet } from '../family/PinSheet.tsx';
import { Quiz } from '../quiz/Quiz.tsx';
import type { AppState, Dispatch } from './state.ts';

interface Props {
  state: AppState;
  family: Family;
  graph: Graph;
  dispatch: Dispatch;
  /** 孩子身份下换成这个孩子，并记住 */
  enterKid: (kid: string) => void;
}

/** 所有弹层从这里出 */
export function Overlays({ state: { overlay, user }, family, graph, dispatch, enterKid }: Props) {
  const close = () => dispatch({ type: 'closeOverlay' });
  const kidOf = (id: string | undefined) => family.kids.find((kid) => kid.id === id);

  switch (overlay.type) {
    case 'quiz': {
      const kid = kidOf(overlay.kid);
      return kid ? (
        <Quiz key="quiz" kid={kid} family={family} graph={graph} node={overlay.node} set={overlay.set} dispatch={dispatch} />
      ) : null;
    }
    case 'explain': {
      const kid = kidOf(overlay.kid);
      return kid ? (
        <Explain key={`explain/${overlay.node}`} kid={kid} family={family} graph={graph} node={overlay.node} dispatch={dispatch} />
      ) : null;
    }
    case 'pin':
      return (
        <PinSheet
          key="pin"
          lock={family.lock}
          onClose={close}
          onDone={() => {
            if (overlay.then === 'addKid') return dispatch({ type: 'openOverlay', overlay: { type: 'kidProfile' } });
            const kid = kidOf(user?.kid) ?? family.kids[0];
            if (kid) dispatch({ type: 'switchUser', user: { role: 'parent', kid: kid.id, tab: 'todo' } });
          }}
        />
      );
    case 'kidProfile':
      return (
        <KidProfile
          key={`profile/${overlay.kid ?? ''}`}
          kid={kidOf(overlay.kid)}
          graph={graph}
          onClose={close}
          onSaved={(id, { isNew, upgraded }) => {
            if (!isNew && !upgraded) return close();
            dispatch({ type: 'viewKid', kid: id });
            dispatch({ type: 'openOverlay', overlay: { type: 'learned', kid: id, guess: true } });
          }}
        />
      );
    case 'learned': {
      const kid = kidOf(overlay.kid);
      // 家长身份下留在家长页面；第一次使用时直接进这个孩子的首页
      const leave = () => (user?.role === 'parent' ? close() : enterKid(overlay.kid));
      return kid ? (
        <Learned
          key={`learned/${kid.id}`}
          kid={kid}
          family={family}
          graph={graph}
          guess={overlay.guess}
          onClose={leave}
          onSaved={() => {
            dispatch({ type: 'viewKid', kid: kid.id });
            leave();
          }}
        />
      ) : null;
    }
    case 'none':
      return null;
  }
}
