import { hasOpenTask, waitingExplanations, type Family, type GraphNode, type TaskKind } from '@kg/core';
import { Button } from '../../ui/index.ts';
import { assign } from '../../usecases/family/parent.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { useSave } from '../common/useSave.tsx';

interface Props {
  kid: string;
  node: GraphNode;
  family: Family;
  /** 只布置哪一种；不写就两种都有 */
  kind?: TaskKind;
}

const NAME: Record<TaskKind, string> = { quiz: '做题', explain: '讲一讲' };

/** 布置做题、布置讲一讲。没有题的知识点只能讲 */
export function AssignButtons({ kid, node, family, kind }: Props) {
  const save = useSave();
  const one = (kind: TaskKind) => {
    const done = hasOpenTask(family, kid, node.id, kind);
    // 讲过还没评价的，先评价再说
    const waiting = kind === 'explain' && !done && waitingExplanations(family, kid).some((item) => item.node === node.id);
    const label = waiting ? '讲好了，等你评价' : `${done ? '已布置' : '布置'}${NAME[kind]}`;
    return (
      <Button
        variant="soft"
        disabled={done || waiting || save.busy}
        aria-label={`${label}：${node.title}`}
        onClick={() => void save.run(() => assign({ kid, node: node.id, kind }))}
      >
        {label}
      </Button>
    );
  };
  return (
    <>
      <div class="row">
        {kind !== 'explain' && hasQuiz(node) && one('quiz')}
        {kind !== 'quiz' && one('explain')}
      </div>
      {save.error}
    </>
  );
}
