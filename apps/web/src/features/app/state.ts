// 界面状态：谁在用、面板显示什么、弹层开着哪个。业务数据不放这里，都从 usecases 读
import type { QuizSet } from '@kg/templates';

export type ParentTab = 'todo' | 'kids';

/** 现在是谁在用。家长的 kid 是正在看哪个孩子 */
export type User = { role: 'kid'; kid: string } | { role: 'parent'; kid: string; tab: ParentTab };

export type Panel = { view: 'home' } | { view: 'node'; node: string };

export type Overlay =
  | { type: 'none' }
  /** set 是打开弹层的那次点按里出好的题 */
  | { type: 'quiz'; kid: string; node: string; set: QuizSet }
  /** 家长密码。then 是通过以后去哪 */
  | { type: 'pin'; then: 'parent' | 'addKid' }
  /** 不带 kid 是新添加 */
  | { type: 'kidProfile'; kid?: string }
  /** 勾选学到哪了。guess：低年级的先勾上 */
  | { type: 'learned'; kid: string; guess: boolean };

export interface AppState {
  user: User | null;
  panel: Panel;
  overlay: Overlay;
  /** 正在看哪个知识点的根源，星图上标出路径 */
  rootsOf: string | null;
  /** 刚点亮的星星；弹层关掉后放一次动画 */
  justLit: string | null;
  /** 窄屏只看星图 */
  mapOnly: boolean;
  /** 每次换使用者加 1，星图据此重新对准任务 */
  visit: number;
}

export type Action =
  | { type: 'switchUser'; user: User }
  /** 家长换一个孩子看；孩子身份时不起作用 */
  | { type: 'viewKid'; kid: string }
  | { type: 'parentTab'; tab: ParentTab }
  | { type: 'openNode'; node: string }
  | { type: 'goHome' }
  | { type: 'toggleRoots'; node: string }
  | { type: 'openOverlay'; overlay: Exclude<Overlay, { type: 'none' }> }
  | { type: 'closeOverlay' }
  | { type: 'justLit'; node: string | null }
  | { type: 'toggleMapOnly' };

export type Dispatch = (action: Action) => void;

export const initialState: AppState = {
  user: null,
  panel: { view: 'home' },
  overlay: { type: 'none' },
  rootsOf: null,
  justLit: null,
  mapOnly: false,
  visit: 0,
};

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'switchUser':
      return { ...initialState, user: action.user, mapOnly: state.mapOnly, visit: state.visit + 1 };
    case 'viewKid':
      if (state.user?.role !== 'parent') return state;
      return { ...state, user: { ...state.user, kid: action.kid }, panel: { view: 'home' }, rootsOf: null, justLit: null };
    case 'parentTab':
      if (state.user?.role !== 'parent') return state;
      return { ...state, user: { ...state.user, tab: action.tab }, panel: { view: 'home' }, rootsOf: null };
    case 'openNode': {
      const rootsOf = state.rootsOf === action.node ? state.rootsOf : null;
      return { ...state, panel: { view: 'node', node: action.node }, rootsOf, mapOnly: false };
    }
    case 'goHome':
      return { ...state, panel: { view: 'home' }, rootsOf: null };
    case 'toggleRoots':
      return { ...state, rootsOf: state.rootsOf === action.node ? null : action.node };
    case 'openOverlay':
      return { ...state, overlay: action.overlay };
    case 'closeOverlay':
      return { ...state, overlay: { type: 'none' } };
    case 'justLit':
      return { ...state, justLit: action.node };
    case 'toggleMapOnly':
      return { ...state, mapOnly: !state.mapOnly };
  }
}
