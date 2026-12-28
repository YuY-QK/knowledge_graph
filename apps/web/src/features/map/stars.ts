import { currentTasks, waitingExplanations, type Family, type Graph, type GraphNode, type KidView, type RelatedKind, type StarState } from '@kg/core';
import { STATE_LABEL } from '../../ui/index.ts';
import { isToday } from '../../usecases/family/store.ts';
import type { StarFilter } from '../app/state.ts';

/** 点开一颗星，和它有关系的分这几种；星图的图例和卡片用同一种叫法 */
export const RELATED_NAME: Record<RelatedKind, string> = { before: '要先会', after: '学会它就能学', again: '再学一次', mixed: '容易弄混', linked: '有关系' };

/** 一颗星要画出来的全部：星图和列表用同一份，两边不会不一致 */
export interface StarInfo {
  node: GraphNode;
  star: StarState;
  task: boolean;
  /** 下一颗要点亮的，轻轻发光，提醒点这里 */
  next: boolean;
  mistakes: number;
  /** 有讲解等家长评价 */
  waiting: boolean;
  selected: boolean;
  onPath: boolean;
  justLit: boolean;
}

interface Context {
  kid: string;
  family: Family;
  graph: Graph;
  view: KidView;
  next: string | undefined;
  selected: string | null;
  /** 要标出来的根源路径，每条从出错的知识点往回走 */
  paths: readonly string[][];
  justLit: string | null;
}

export function starInfos({ kid, family, graph, view, next, selected, paths, justLit }: Context): StarInfo[] {
  const waiting = new Set(waitingExplanations(family, kid).map((one) => one.node));
  const tasks = new Set(currentTasks(family, kid, isToday).filter((task) => task.doneAt === null).map((task) => task.node));
  const onPath = new Set(paths.flat());
  return graph.nodes.map((node) => ({
    node,
    star: view.star(node.id),
    task: tasks.has(node.id),
    next: tasks.size === 0 && next === node.id,
    mistakes: view.openMistakes(node.id),
    waiting: waiting.has(node.id),
    selected: selected === node.id,
    onPath: onPath.has(node.id),
    justLit: justLit === node.id,
  }));
}

/** 读屏时说的名字 */
export const starLabel = ({ node, star, task, mistakes, waiting }: StarInfo): string =>
  [node.title, STATE_LABEL[star.state], task && '有任务', mistakes > 0 && `${mistakes} 道错题没订正`, waiting && '讲解等家长评价'].filter(Boolean).join('，');

export const inFilter = ({ star, mistakes }: StarInfo, filter: StarFilter): boolean =>
  filter === 'all' || (filter === 'mistakes' ? mistakes > 0 : star.state === filter);
