import type { Family, GraphNode, Kid, KidView } from '@kg/core';
import { Button } from '../../ui/index.ts';
import { storeLearned } from '../../usecases/family/parent.ts';
import type { Dispatch } from '../app/state.ts';
import { useSave } from '../common/useSave.tsx';
import { AssignButtons } from './AssignButtons.tsx';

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
  const unlearned = view.star(node.id).state === 'unlearned';
  return (
    <>
      <AssignButtons kid={kid.id} node={node} family={family} />
      <Button variant="soft" wide aria-expanded={showRoots} onClick={() => dispatch({ type: 'toggleRoots', node: node.id })}>
        {showRoots ? '收起根源' : '找根源'}
      </Button>
      {!unlearned && (
        <Button variant="soft" wide onClick={() => dispatch({ type: 'recordMistake', node: node.id })}>
          记错题
        </Button>
      )}
      <Button variant="soft" wide disabled={save.busy} onClick={() => void save.run(() => storeLearned(kid, new Map([[node.id, unlearned]])))}>
        {unlearned ? '标记学过' : '标记没学'}
      </Button>
      {save.error}
    </>
  );
}
