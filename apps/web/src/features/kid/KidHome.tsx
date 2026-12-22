import { currentTasks, scopeGrade, type Family, type Graph, type Kid, type KidView } from '@kg/core';
import { useEffect } from 'preact/hooks';
import { Button, Notice, StatBar, STATE_LABEL, StateIcon, TaskRow, type StateName } from '../../ui/index.ts';
import { isToday } from '../../usecases/family/store.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { gradeName } from '../common/describe.ts';
import { startQuiz } from '../quiz/start.ts';
import './kid.css';

const STATES: { state: StateName; color: string; meaning: string }[] = [
  { state: 'lit', color: 'var(--star)', meaning: '黄色星星，已经学会' },
  { state: 'ready', color: 'var(--primary)', meaning: '黄边圆圈，学过了还没点亮' },
  { state: 'dim', color: 'var(--muted)', meaning: '灰蓝星星，该复习了' },
  { state: 'unlearned', color: 'var(--field-line)', meaning: '虚线圈，还没学到' },
];

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  dispatch: Dispatch;
}

export function KidHome({ kid, family, graph, view, dispatch }: Props) {
  const tasks = currentTasks(family, kid.id, isToday).filter((task) => graph.byId.get(task.node)?.hidden === false);
  const left = tasks.filter((task) => task.doneAt === null).length;
  const headline = tasks.length === 0 ? '今天没有任务' : left > 0 ? `还有 ${left} 个任务` : '今天的任务都做完啦';
  const counts: Record<StateName, number> = { lit: 0, ready: 0, dim: 0, unlearned: 0 };
  for (const id of view.visible) counts[view.star(id).state] += 1;
  const nothingLearned = counts.lit + counts.ready + counts.dim === 0;
  const empty = nothingLearned ? '星图还是空的。请家长勾一下你学过哪些。' : '可以点星图上的星星，自己看看。';
  const shownGrade = scopeGrade(graph, kid.grade);

  useEffect(() => stopSpeaking, []);
  const readAloud = () => {
    const list = tasks
      .filter((task) => task.doneAt === null)
      .map((task) => `${task.kind === 'quiz' ? '做题' : '讲一讲'}，${graph.byId.get(task.node)!.title}。`);
    speak(`${kid.name}，${headline}。${list.join('')}${tasks.length === 0 ? empty : ''}`);
  };

  return (
    <div class="kid-home">
      <h2>
        {kid.name}，{headline}
      </h2>
      {kid.grade <= 2 && speechSupported() && (
        <Button variant="soft" onClick={readAloud}>
          听一听
        </Button>
      )}
      {tasks.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <div>
          {tasks.map((task) => (
            <TaskRow key={task.id} kind={task.kind} title={graph.byId.get(task.node)!.title} done={task.doneAt !== null}>
              {/* 讲一讲 M2 再做，先不给入口 */}
              {task.kind === 'quiz' && (
                <Button onClick={() => startQuiz(dispatch, kid, family, graph.byId.get(task.node)!)}>
                  开始
                </Button>
              )}
            </TaskRow>
          ))}
        </div>
      )}
      <h3>我的星图</h3>
      <StatBar segments={STATES.map(({ state, color }) => ({ label: STATE_LABEL[state], count: counts[state], color }))} />
      <ul class="legend" aria-label="图例">
        {STATES.map(({ state, meaning }) => (
          <li key={state}>
            <StateIcon state={state} />
            <span>
              <b>{STATE_LABEL[state]}</b>：{meaning}
            </span>
          </li>
        ))}
      </ul>
      {shownGrade !== kid.grade && (
        <Notice>
          {gradeName(kid.grade)}的知识点还没加进来，先显示到{gradeName(shownGrade)}。
        </Notice>
      )}
      <a class="small-link" href="#/check">
        设备测试
      </a>
    </div>
  );
}
