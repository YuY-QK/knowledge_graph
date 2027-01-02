import { bookName, currentTasks, hasOpenTask, lastPlacement, openPlacement, subjectName, type Family, type Graph, type Kid, type KidView, type Task } from '@kg/core';
import { Button, Card, Notice, TaskRow } from '../../ui/index.ts';
import { waitingElsewhere } from '../../usecases/family/explain.ts';
import { cancel } from '../../usecases/family/parent.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { isToday } from '../../usecases/family/store.ts';
import type { Dispatch } from '../app/state.ts';
import { describeReason } from '../common/describe.ts';
import { settings } from '../common/settings.ts';
import { useSave } from '../common/useSave.tsx';
import { AssignButtons } from './AssignButtons.tsx';
import { backupDue, firstUse } from './Backup.tsx';
import { Preps } from './Preps.tsx';
import { Reviews } from './Reviews.tsx';
import { Tellings } from './Tellings.tsx';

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
  const placement = openPlacement(family, kid.id);
  const placed = lastPlacement(family, kid.id);
  const toPlacement = () => dispatch({ type: 'openOverlay', overlay: { type: 'placement', kid: kid.id } });
  const all = view.reviewList();
  const review = all.slice(0, MAX_REVIEW);
  /** 到时间了还没轮到的。没有题的轮不到，不算 */
  const queued = view.visible.filter((id) => {
    const star = view.star(id);
    return star.state === 'lit' && star.queued && hasQuiz(graph.byId.get(id)!);
  }).length;
  const assignable = all.some(({ id }) => hasQuiz(graph.byId.get(id)!) && !hasOpenTask(family, kid.id, id, 'quiz'));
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
      {!placement && placed?.appliedAt === null && (
        <Notice tone="good" title={`${kid.name}的摸底做完了`}>
          <Button onClick={toPlacement}>看结果，更新星星</Button>
        </Notice>
      )}
      {waitingElsewhere(kid.id).map(({ subject, count }) => (
        <Notice key={subject}>
          {subjectName(subject)}还有 {count} 个讲解等你评价，在左上角换到{subjectName(subject)}就能看到。
        </Notice>
      ))}
      <Reviews kid={kid.id} family={family} graph={graph} dispatch={dispatch} />
      <h3>今天布置的任务（{tasks.length + (placement ? 1 : 0)}）</h3>
      {tasks.length === 0 && !placement ? (
        <p class="muted">还没有布置。</p>
      ) : (
        <div>
          {placement && (
            <TaskRow kind="placement" title={`从${bookName(placement.book)}考起${placement.answers.length > 0 ? `，做了 ${placement.answers.length} 道` : ''}`} done={false}>
              <Button variant="text" onClick={toPlacement}>
                查看
              </Button>
            </TaskRow>
          )}
          {tasks.map((task) => (
            <Row key={task.id} task={task} title={titleOf(task.node)} />
          ))}
        </div>
      )}
      <Preps kid={kid} family={family} graph={graph} dispatch={dispatch} />
      <Tellings kid={kid} family={family} graph={graph} dispatch={dispatch} />
      <h3>待复习清单</h3>
      {assignable && (
        <Button wide onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'assignToday', kid: kid.id } })}>
          一键布置今天的复习
        </Button>
      )}
      {review.length === 0 ? (
        <p class="muted">
          {learned ? '今天没有要复习的。' : '还没有学过的知识点。可以到“孩子”里点“学到哪了”，选一下学到哪里，拿不准就点“摸底”；孩子学会了也能自己点亮。'}
        </p>
      ) : (
        <div class="group">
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
              <AssignButtons kid={kid.id} node={graph.byId.get(item.id)!} family={family} />
            </Card>
          ))}
          {all.length > review.length && (
            <p class="muted">还有 {all.length - review.length} 个没列出来。点星图上的星星，也能布置。</p>
          )}
        </div>
      )}
      {queued > 0 && <p class="muted">还有 {queued} 颗也到时间了，正排着队：每天自己轮到几颗，最多 {view.daily} 颗，不用催，也不用一次补完。</p>}
    </>
  );
}
