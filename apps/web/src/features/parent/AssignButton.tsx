import { hasOpenTask, type Family, type GraphNode } from '@kg/core';
import { Button } from '../../ui/index.ts';
import { assign } from '../../usecases/family/parent.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { useSave } from '../common/useSave.tsx';

interface Props {
  kid: string;
  node: GraphNode;
  family: Family;
}

/** 布置做题。没有题的知识点不显示 */
export function AssignButton({ kid, node, family }: Props) {
  const save = useSave();
  if (!hasQuiz(node)) return null;
  const done = hasOpenTask(family, kid, node.id, 'quiz');
  return (
    <>
      <Button
        variant="soft"
        disabled={done || save.busy}
        aria-label={`${done ? '已布置' : '布置做题'}：${node.title}`}
        onClick={() => void save.run(() => assign({ kid, node: node.id, kind: 'quiz' }))}
      >
        {done ? '已布置' : '布置做题'}
      </Button>
      {save.error}
    </>
  );
}
