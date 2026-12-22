import { hasOpenTask, type Family, type GraphNode, type TaskKind } from '@kg/core';
import { Button } from '../../ui/index.ts';
import { assign } from '../../usecases/family/parent.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { useSave } from '../common/useSave.tsx';

interface Props {
  kid: string;
  node: GraphNode;
  family: Family;
  kind: TaskKind;
}

const NAME: Record<TaskKind, string> = { quiz: '布置做题', explain: '布置讲一讲' };
const DONE: Record<TaskKind, string> = { quiz: '已布置', explain: '已布置讲一讲' };

/** 布置任务。没有题的知识点不能布置做题 */
export function AssignButton({ kid, node, family, kind }: Props) {
  const save = useSave();
  if (kind === 'quiz' && !hasQuiz(node)) return null;
  const done = hasOpenTask(family, kid, node.id, kind);
  const label = (done ? DONE : NAME)[kind];
  return (
    <>
      <Button
        variant="soft"
        disabled={done || save.busy}
        aria-label={`${label}：${node.title}`}
        onClick={() => void save.run(() => assign({ kid, node: node.id, kind }))}
      >
        {label}
      </Button>
      {save.error}
    </>
  );
}
