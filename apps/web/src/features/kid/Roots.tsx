import type { Graph, KidView } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { NodeChip, Notice } from '../../ui/index.ts';
import { describeReason } from '../common/describe.ts';

interface Props {
  node: string;
  graph: Graph;
  view: KidView;
  onOpen: (node: string) => void;
  /** 每一条根源下面的按钮，家长用来直接布置 */
  actions?: (node: string) => ComponentChildren;
}

/** 可能的根源，越靠前越可能 */
export function Roots({ node, graph, view, onOpen, actions }: Props) {
  const titleOf = (id: string) => graph.byId.get(id)!.title;
  const roots = view.roots(node);
  if (roots.length === 0) {
    return <Notice>前面的知识都亮着，问题可能就在这个知识点本身，多练几道就好</Notice>;
  }
  return (
    <ol class="roots" aria-label="可能的根源">
      {roots.map((root) => (
        <li key={root.id}>
          <NodeChip state={view.star(root.id).state} label={titleOf(root.id)} onClick={() => onOpen(root.id)} />
          <p>{root.reasons.map((reason) => describeReason(reason, titleOf)).join('，')}</p>
          <p class="path">{[...root.path].reverse().map(titleOf).join(' → ')}</p>
          {actions?.(root.id)}
        </li>
      ))}
    </ol>
  );
}
