import type { Family, GraphNode, Kid, KidView } from '@kg/core';
import { Button } from '../../ui/index.ts';
import { storeLearned } from '../../usecases/family/parent.ts';
import type { Dispatch, Overlay, Step } from '../app/state.ts';
import { useSave } from '../common/useSave.tsx';
import { AssignButtons } from './AssignButtons.tsx';

interface Props {
  /** 正在看哪一步，只给和它有关的操作 */
  step: Step;
  kid: Kid;
  family: Family;
  view: KidView;
  node: GraphNode;
  showRoots: boolean;
  dispatch: Dispatch;
}

/** 知识卡片上家长的操作 */
export function CardActions({ step, kid, family, view, node, showRoots, dispatch }: Props) {
  const button = (label: string, onClick: () => void) => (
    <Button variant="soft" onClick={onClick}>
      {label}
    </Button>
  );
  const open = (label: string, overlay: Exclude<Overlay, { type: 'none' }>) => button(label, () => dispatch({ type: 'openOverlay', overlay }));
  switch (step) {
    case 'learn':
      return open('编辑', { type: 'editNode', node: node.id, book: node.book });
    case 'do':
      return open('换一个，或者不用', { type: 'editNode', node: node.id, book: node.book });
    case 'practice':
      return (
        <>
          <AssignButtons kid={kid.id} node={node} family={family} kind="quiz" />
          {open('题目', { type: 'questions', node: node.id })}
        </>
      );
    case 'tell':
      return <AssignButtons kid={kid.id} node={node} family={family} kind="explain" />;
    case 'mend':
      return (
        <>
          {view.star(node.id).state !== 'unlearned' && button('记错题', () => dispatch({ type: 'recordMistake', node: node.id }))}
          <Button variant="soft" aria-expanded={showRoots} onClick={() => dispatch({ type: 'toggleRoots', node: node.id })}>
            {showRoots ? '收起根源' : '找根源'}
          </Button>
          {open('连线', { type: 'connect', node: node.id })}
          {open('加补充', { type: 'note', node: node.id })}
        </>
      );
  }
}

/** 学没学过，和在看哪一步没有关系，放在卡片最上面 */
export function LearnedButton({ kid, view, node }: Pick<Props, 'kid' | 'view' | 'node'>) {
  const save = useSave();
  const unlearned = view.star(node.id).state === 'unlearned';
  return (
    <>
      <Button variant="soft" disabled={save.busy} onClick={() => void save.run(() => storeLearned(kid, new Map([[node.id, unlearned]])))}>
        {unlearned ? '标记学过' : '标记没学'}
      </Button>
      {save.error}
    </>
  );
}
