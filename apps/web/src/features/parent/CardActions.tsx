import type { Family, GraphNode, Kid, KidView } from '@kg/core';
import { Button } from '../../ui/index.ts';
import { storeLearned } from '../../usecases/family/parent.ts';
import type { Dispatch, Overlay } from '../app/state.ts';
import { useSave } from '../common/useSave.tsx';
import { AssignButton } from './AssignButton.tsx';

interface Props {
  kid: Kid;
  family: Family;
  view: KidView;
  node: GraphNode;
  showRoots: boolean;
  dispatch: Dispatch;
}

/** 知识卡片上家长的操作 */
export function CardActions({ kid, family, view, node, showRoots, dispatch }: Props) {
  const save = useSave();
  const open = (overlay: Exclude<Overlay, { type: 'none' }>) => dispatch({ type: 'openOverlay', overlay });
  const unlearned = view.star(node.id).state === 'unlearned';
  return (
    <>
      <AssignButton kid={kid.id} node={node} family={family} kind="quiz" />
      <AssignButton kid={kid.id} node={node} family={family} kind="explain" />
      <Button variant="soft" onClick={() => dispatch({ type: 'parentTab', tab: 'mistakes', about: node.id })}>
        记错题
      </Button>
      <Button variant="soft" aria-expanded={showRoots} onClick={() => dispatch({ type: 'toggleRoots', node: node.id })}>
        {showRoots ? '收起根源' : '找根源'}
      </Button>
      <Button variant="soft" disabled={save.busy} onClick={() => void save.run(() => storeLearned(kid, new Map([[node.id, unlearned]])))}>
        {unlearned ? '标记学过' : '标记没学'}
      </Button>
      <Button variant="soft" onClick={() => open({ type: 'editNode', node: node.id, book: node.book })}>
        编辑
      </Button>
      <Button variant="soft" onClick={() => open({ type: 'questions', node: node.id })}>
        题目
      </Button>
      <Button variant="soft" onClick={() => open({ type: 'connect', node: node.id })}>
        连线
      </Button>
      <Button variant="soft" onClick={() => open({ type: 'note', node: node.id })}>
        加补充
      </Button>
      {save.error}
    </>
  );
}
