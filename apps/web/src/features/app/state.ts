// 界面状态：谁在用、面板显示什么、弹层开着哪个。业务数据不放这里，都从 usecases 读
import type { Book, Question, Subject } from '@kg/core';
import type { StateName } from '../../ui/index.ts';
import type { Asked } from '../../usecases/family/quiz.ts';

export type ParentTab = 'report' | 'todo' | 'mistakes' | 'content' | 'kids' | 'settings';

/** 现在是谁在用。家长的 kid 是正在看哪个孩子；about 是从哪个知识点来记错题的 */
export type User = { role: 'kid'; kid: string } | { role: 'parent'; kid: string; tab: ParentTab; about?: string };

/** 知识卡片分成的五步：学、做、练、讲、补 */
export type Step = 'learn' | 'do' | 'practice' | 'tell' | 'mend';

/** step 是自己点开的那一步；null 表示按星星的状态来 */
export type Panel = { view: 'home' } | { view: 'node'; node: string; step: Step | null };

/** 左边怎么看：按知识的关系摆的星图，或者按册按单元排的列表 */
export type MapView = 'stars' | 'grid';
/** 列表里只看哪一种 */
export type StarFilter = 'all' | StateName | 'mistakes';
/** 孩子首页的三页 */
export type KidTab = 'today' | 'stars' | 'mistakes';

/** 一次做题，在打开弹层的那次点按里出好。node 是单独练的知识点，null 是几个混着做；problems 是出不了题的原因 */
export interface QuizSession {
  node: string | null;
  asks: Asked[];
  problems: string[];
}

export type Overlay =
  | { type: 'none' }
  | { type: 'quiz'; kid: string; set: QuizSession }
  /** 星座册 */
  | { type: 'constellations'; kid: string }
  /** 一键布置 */
  | { type: 'assignToday'; kid: string }
  /** 打印错题 */
  | { type: 'print'; kid: string }
  /** 家长密码。then 是通过以后去哪；change 是换一个新密码 */
  | { type: 'pin'; then: 'parent' | 'addKid' | 'change' }
  /** 不带 kid 是新添加 */
  | { type: 'kidProfile'; kid?: string }
  /** 勾选学到哪了。guess：低年级的先勾上；subject 不写是正在看的学科 */
  | { type: 'learned'; kid: string; guess: boolean; subject?: Subject }
  /** 孩子讲一讲 */
  | { type: 'explain'; kid: string; node: string }
  /** 动手：打开一个操作台 */
  | { type: 'lab'; lab: string }
  /** 英语的听读拼；带 kid 的，练完接着给他出题 */
  | { type: 'drill'; node: string; kid?: string }
  /** 家长布置摸底、看结果。subject 不写是正在看的学科 */
  | { type: 'placement'; kid: string; subject?: Subject }
  /** 孩子做摸底。first 是打开弹层的那次点按里出好的题 */
  | { type: 'placementQuiz'; kid: string; placement: string; first: { node: string; question: Question } | null }
  /** 孩子预习一个知识点 */
  | { type: 'prep'; kid: string; node: string }
  /** 家长布置预习 */
  | { type: 'assignPrep'; kid: string }
  | { type: 'import' }
  /** 不带 node 是新建；book 是先选好的那一册 */
  | { type: 'editNode'; node?: string; book: Book }
  | { type: 'questions'; node: string }
  /** 不带 id 是新建；copy 是照着哪个做；node：存好以后就用在这个知识点上 */
  | { type: 'template'; id?: string; copy?: string; node?: string }
  /** template 是出题时用的编号，自带的和自己做的都可以 */
  | { type: 'useTemplate'; template: string }
  /** 一次加很多个知识点 */
  | { type: 'manyNodes'; book: Book }
  | { type: 'connect'; node: string }
  | { type: 'note'; node: string }
  | { type: 'restore' }
  /** 连上同步 */
  | { type: 'sync' }
  /** 不带 kid 是清空全部 */
  | { type: 'erase'; kid?: string };

export interface AppState {
  user: User | null;
  panel: Panel;
  overlay: Overlay;
  /** 孩子正在看“今天的路线”，不是星图 */
  route: boolean;
  /** 正在做路线里的一步，做完要回到路线 */
  onRoute: boolean;
  /** 正在看哪个知识点的根源，星图上标出路径 */
  rootsOf: string | null;
  /** 从知识卡片点“记错题”时，先选好的知识点 */
  mistakeFor: string | null;
  /** 刚点亮的星星；弹层关掉后放一次动画 */
  justLit: string | null;
  /** 自己点开看的那一册（bookOrder）；null 表示按学习进度来 */
  book: number | null;
  mapView: MapView;
  filter: StarFilter;
  kidTab: KidTab;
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
  /** 去错题页记一笔，先选好这个知识点 */
  | { type: 'recordMistake'; node: string }
  /** book：知识点可能不在现在的星图上时，换到它那一册 */
  | { type: 'openNode'; node: string; book?: number; step?: Step }
  /** 知识卡片上换一步看 */
  | { type: 'pickStep'; step: Step }
  /** 换一册看 */
  | { type: 'pickBook'; book: number }
  /** 不带 filter 就看全部 */
  | { type: 'showMap'; view: MapView; filter?: StarFilter }
  /** 在星图上去看别的一团：合上卡片，露出后面的 */
  | { type: 'closeCard' }
  | { type: 'kidTab'; tab: KidTab }
  | { type: 'goHome' }
  /** 孩子去今天的路线、去看星图 */
  | { type: 'goRoute' }
  | { type: 'goMap'; tab?: KidTab }
  /** 开始做路线里的一步 */
  | { type: 'startStep' }
  | { type: 'toggleRoots'; node: string }
  | { type: 'openOverlay'; overlay: Exclude<Overlay, { type: 'none' }> }
  | { type: 'closeOverlay' }
  | { type: 'justLit'; node: string | null }
  | { type: 'toggleMapOnly' }
  /** 换了学科：回到首页，星图重新对准 */
  | { type: 'switchSubject' };

export type Dispatch = (action: Action) => void;

export const initialState: AppState = {
  user: null,
  panel: { view: 'home' },
  overlay: { type: 'none' },
  route: true,
  onRoute: false,
  rootsOf: null,
  mistakeFor: null,
  justLit: null,
  book: null,
  mapView: 'stars',
  filter: 'all',
  kidTab: 'today',
  mapOnly: false,
  visit: 0,
};

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'switchUser':
      return { ...initialState, user: action.user, mapView: state.mapView, mapOnly: state.mapOnly, visit: state.visit + 1 };
    case 'viewKid':
      if (state.user?.role !== 'parent') return state;
      return { ...state, user: { ...state.user, kid: action.kid }, panel: { view: 'home' }, rootsOf: null, mistakeFor: null, justLit: null, book: null };
    case 'parentTab':
      if (state.user?.role !== 'parent') return state;
      return { ...state, user: { ...state.user, tab: action.tab }, panel: { view: 'home' }, rootsOf: null, mistakeFor: null };
    case 'recordMistake':
      if (state.user?.role !== 'parent') return state;
      return { ...state, user: { ...state.user, tab: 'mistakes' }, panel: { view: 'home' }, rootsOf: null, mistakeFor: action.node };
    case 'openNode': {
      const rootsOf = state.rootsOf === action.node ? state.rootsOf : null;
      return { ...state, panel: { view: 'node', node: action.node, step: action.step ?? null }, route: false, rootsOf, book: action.book ?? state.book, mapOnly: false };
    }
    case 'pickStep':
      return state.panel.view === 'node' ? { ...state, panel: { ...state.panel, step: action.step } } : state;
    case 'pickBook':
      return { ...state, book: action.book, panel: { view: 'home' }, route: false, onRoute: false, kidTab: 'stars', filter: 'all', rootsOf: null, visit: state.visit + 1 };
    case 'showMap':
      return { ...state, mapView: action.view, filter: action.filter ?? 'all' };
    case 'closeCard': {
      const { user } = state;
      // “学习情况”铺满整页，会盖住星图：换到待办
      const kept = user?.role === 'parent' && user.tab === 'report' ? { ...user, tab: 'todo' as const } : user;
      return { ...state, user: kept, panel: { view: 'home' }, rootsOf: null };
    }
    case 'kidTab':
      return { ...state, kidTab: action.tab };
    case 'goHome':
      return { ...state, panel: { view: 'home' }, onRoute: false, rootsOf: null };
    case 'goRoute':
      return { ...state, panel: { view: 'home' }, overlay: { type: 'none' }, route: true, onRoute: false, rootsOf: null };
    case 'goMap':
      return { ...state, panel: { view: 'home' }, route: false, onRoute: false, kidTab: action.tab ?? 'today', mapOnly: false, visit: state.visit + 1 };
    case 'startStep':
      return { ...state, onRoute: true };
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
    case 'switchSubject':
      return { ...state, onRoute: false, panel: { view: 'home' }, rootsOf: null, mistakeFor: null, justLit: null, book: null, filter: 'all', visit: state.visit + 1 };
  }
}
