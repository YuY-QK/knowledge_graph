import type { Graph, RouteStep } from '@kg/core';
import type { RouteView } from '../../usecases/family/route.ts';

/** 一步叫什么、做的是什么，孩子和家长看到的一样 */
export function describeStep({ kind, nodes, assigned }: RouteStep, graph: Graph, learned: (id: string) => boolean): { title: string; about: string; how: string } {
  const title = nodes[0] === undefined ? '' : graph.byId.get(nodes[0])!.title;
  switch (kind) {
    case 'placement':
      return { title: '看看会多少', about: '做几道题', how: '会的就答，不会的点“这个我不会”。' };
    case 'review':
      return { title: '复习旧星星', about: nodes.length === 1 ? title : `${nodes.length} 颗${assigned ? '，家长布置的' : '该复习的'}`, how: nodes.length === 1 ? '做几道题，就记得更牢。' : '几种题混着做，就记得更牢。' };
    case 'mend':
      return { title: '补错题', about: title, how: '先看看上次错在哪，再做几道同类的。' };
    case 'learn':
      return learned(nodes[0]!)
        ? { title: '点亮一颗星', about: title, how: '学过了，做几道题点亮它。' }
        : { title: '学一颗新星', about: title, how: '先看讲解和例题，看懂了再做题。' };
    case 'prep':
      return { title: '预习', about: title, how: '还没上课，先看一看、试一试，不算对错。' };
    case 'explain':
      return { title: '讲给家长听', about: title, how: '当一回小老师，讲明白就行。' };
  }
}

export function headline({ steps, current }: RouteView): string {
  if (steps.length === 0) return '今天没有要做的';
  if (current < 0) return '今天的都做完啦！';
  const done = steps.filter((step) => step.done).length;
  return done === 0 ? `今天有 ${steps.length} 步` : `今天有 ${steps.length} 步，做完 ${done} 步了`;
}
