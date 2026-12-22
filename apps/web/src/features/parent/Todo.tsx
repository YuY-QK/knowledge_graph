import { currentTasks, type Family, type Graph, type Kid, type KidView, type Task } from '@kg/core';
import { Button, Card, Notice, TaskRow } from '../../ui/index.ts';
import { waitingExplanations } from '../../usecases/family/explain.ts';
import { cancel } from '../../usecases/family/parent.ts';
import { isToday } from '../../usecases/family/store.ts';
import type { Dispatch } from '../app/state.ts';
import { describeReason } from '../common/describe.ts';
import { settings } from '../common/settings.ts';
import { useSave } from '../common/useSave.tsx';
import { AssignButton } from './AssignButton.tsx';
import { backupDue, firstUse } from './Backup.tsx';
import { ReviewCard } from './Reviews.tsx';

const MAX_REVIEW = 8;

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  dispatch: Dispatch;
}

function Row({ task, title }: { task: Task; title: string }) {
  const save = useSave();
  return (
    <>
      <TaskRow kind={task.kind} title={title} done={task.doneAt !== null}>
        <Button variant="text" disabled={save.busy} aria-label={`撤回：${title}`} onClick={() => void save.run(() => cancel(task))}>
          撤回
        </Button>
      </TaskRow>
      {save.error}
    </>
  );
}

export function Todo({ kid, family, graph, view, dispatch }: Props) {
  const titleOf = (id: string) => graph.byId.get(id)!.title;
  const tasks = currentTasks(family, kid.id, isToday).filter((task) => graph.byId.get(task.node)?.hidden === false);
  const waiting = waitingExplanations(family, kid.id).filter((one) => graph.byId.has(one.node));
  const all = view.reviewList();
  const review = all.slice(0, MAX_REVIEW);
  const learned = view.visible.some((id) => view.star(id).state !== 'unlearned');

  return (
    <>
      {backupDue(firstUse(family)) && (
        <Notice>
          {settings().backupAt ? '超过 30 天没有备份了。' : '还没有下载过备份。'}
          <Button variant="text" onClick={() => dispatch({ type: 'parentTab', tab: 'settings' })}>
            去备份
          </Button>
        </Notice>
      )}
      {waiting.length > 0 && (
        <>
          <h3>等你评价的讲解（{waiting.length}）</h3>
          <div>
            {waiting.map((one) => (
              <ReviewCard key={one.id} explanation={one} node={graph.byId.get(one.node)!} />
            ))}
          </div>
        </>
      )}
      <h3>今天布置的任务（{tasks.length}）</h3>
      {tasks.length === 0 ? (
        <p class="muted">还没有布置。</p>
      ) : (
        <div>
          {tasks.map((task) => (
            <Row key={task.id} task={task} title={titleOf(task.node)} />
          ))}
        </div>
      )}
      <h3>待复习清单</h3>
      {review.length === 0 ? (
        <p class="muted">
          {learned ? '都亮着，暂时不用复习。' : '还没有学过的知识点。可以到“孩子”里点“学到哪了”，选一下学到哪里；孩子学会了也能自己点亮。'}
        </p>
      ) : (
        <div>
          {review.map((item) => (
            <Card
              key={item.id}
              title={
                <Button variant="text" onClick={() => dispatch({ type: 'openNode', node: item.id })}>
                  {titleOf(item.id)}
                </Button>
              }
            >
              <p>{item.reasons.map((reason) => describeReason(reason, titleOf)).join('，')}</p>
              <div class="row">
                <AssignButton kid={kid.id} node={graph.byId.get(item.id)!} family={family} kind="quiz" />
                <AssignButton kid={kid.id} node={graph.byId.get(item.id)!} family={family} kind="explain" />
              </div>
            </Card>
          ))}
          {all.length > review.length && (
            <p class="muted">还有 {all.length - review.length} 个没列出来。点星图上的星星，也能布置。</p>
          )}
        </div>
      )}
    </>
  );
}
