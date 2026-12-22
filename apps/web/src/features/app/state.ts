// 界面状态：谁在用、面板显示什么、弹层开着哪个。业务数据不放这里，都从 usecases 读

/** 现在是谁在用。家长模式由后面的批次接入 */
export type User = { role: 'kid'; kid: string } | { role: 'parent' };

export type Panel = { view: 'home' } | { view: 'node'; node: string };

export type Overlay =
  | { type: 'none' }
  | { type: 'quiz'; kid: string; node: string }
  /** 输家长密码 */
  | { type: 'pin' }
  /** 不带 kid 是新添加 */
  | { type: 'kidProfile'; kid?: string }
  /** 勾选学到哪了 */
  | { type: 'learned'; kid: string };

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
}

export type Action =
  | { type: 'switchUser'; user: User }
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
};

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'switchUser':
      return { ...initialState, user: action.user, mapOnly: state.mapOnly };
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
