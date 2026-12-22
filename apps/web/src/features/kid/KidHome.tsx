import {
  bookOrder, currentTasks, nextBook, nextStar, scopeGrade, type BookProgress, type Family, type Graph, type GraphNode, type Kid, type KidView,
} from '@kg/core';
import { useEffect } from 'preact/hooks';
import { Button, Icon, Notice, RichText, STATE_LABEL, StateIcon, TaskRow, type StateName } from '../../ui/index.ts';
import { recentReviews } from '../../usecases/family/explain.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { isToday } from '../../usecases/family/store.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { bookName, gradeName } from '../common/describe.ts';
import { startQuiz } from '../quiz/start.ts';
import './kid.css';

const LEGEND: { state: StateName; meaning: string }[] = [
  { state: 'lit', meaning: '学会了' },
  { state: 'ready', meaning: '学过了' },
  { state: 'dim', meaning: '该复习了' },
  { state: 'unlearned', meaning: '还没开始' },
];

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  books: readonly BookProgress[];
  /** 正在看的那一册 */
  book: BookProgress;
  dispatch: Dispatch;
}

/** 变暗最久的那颗，最该先复习 */
function mostFaded(graph: Graph, view: KidView): GraphNode | undefined {
  let found: { id: string; days: number } | undefined;
  for (const id of view.visible) {
    const star = view.star(id);
    if (star.state === 'dim' && star.daysOver > (found?.days ?? 0)) found = { id, days: star.daysOver };
  }
  return found && graph.byId.get(found.id);
}

export function KidHome({ kid, family, graph, view, books, book, dispatch }: Props) {
  const tasks = currentTasks(family, kid.id, isToday).filter((task) => graph.byId.get(task.node)?.hidden === false);
  const reviews = recentReviews(family, kid.id).filter((one) => graph.byId.has(one.node));
  const left = tasks.filter((task) => task.doneAt === null).length;
  const headline = tasks.length === 0 ? (book.finished ? '真棒' : '来点亮星星吧') : left > 0 ? `还有 ${left} 个任务` : '今天的任务都做完啦';
  const faded = mostFaded(graph, view);
  const next = nextStar(book, view);
  const later = book.finished ? nextBook(books, book) : undefined;
  const name = bookName(book);
  const total = book.nodes.length;
  const progress = `${book.finished ? `${total} 颗全学会了` : `学会了 ${book.done} 颗，还差 ${total - book.done} 颗`}${book.dim > 0 ? `，其中 ${book.dim} 颗变暗了` : ''}`;
  const shownGrade = scopeGrade(graph, kid.grade);

  useEffect(() => stopSpeaking, []);
  const readAloud = () => {
    const list = tasks
      .filter((task) => task.doneAt === null)
      .map((task) => `${task.kind === 'quiz' ? '做题' : '讲一讲'}，${graph.byId.get(task.node)!.title}。`);
    if (left === 0 && faded) list.push(`${faded.title}变暗了，来复习一下。`);
    if (left === 0 && next) list.push(`下一颗星是${next.title}。`);
    speak(`${kid.name}，${headline}。${list.join('')}${name}，${progress}。`);
  };

  const open = (node: GraphNode) => dispatch({ type: 'openNode', node: node.id, book: bookOrder(node.book) });
  /** 没学的先看讲解，学过的直接做题 */
  const suggestion = (node: GraphNode, title: string, variant: 'star' | 'soft') => {
    const state = view.star(node.id).state;
    const quiz = state !== 'unlearned' && hasQuiz(node);
    return (
      <section class={`next-star ${variant}`} aria-label={title}>
        <StateIcon state={state} />
        <div>
          <p>{title}</p>
          <b>{node.title}</b>
        </div>
        <Button variant={variant} wide onClick={() => (quiz ? startQuiz(dispatch, kid, family, node) : open(node))}>
          {state === 'dim' ? '让它重新亮起来' : quiz ? '去点亮它' : '去看看'}
        </Button>
      </section>
    );
  };

  return (
    <div class="kid-home">
      <h2>
        {kid.name}，{headline}
      </h2>
      {kid.grade <= 2 && speechSupported() && (
        <Button variant="soft" onClick={readAloud}>
          <Icon name="sound" />
          听一听
        </Button>
      )}
      {reviews.length > 0 && (
        <div class="reviews">
          {reviews.map((one) => {
            const title = graph.byId.get(one.node)!.title;
            const missed = one.checks.filter((check) => !check.ok);
            return one.status === 'clear' ? (
              <Notice key={one.id} tone="good" title={`「${title}」讲得真明白！`}>
                星星亮起来了。
              </Notice>
            ) : (
              <Notice key={one.id} title={`「${title}」再练练，再讲一次`}>
                {missed.length > 0 && <RichText text={`想一想：${missed.map((check) => check.text).join('；')}`} />}
              </Notice>
            );
          })}
        </div>
      )}
      {tasks.length > 0 && (
        <div>
          {tasks.map((task) => (
            <TaskRow key={task.id} kind={task.kind} title={graph.byId.get(task.node)!.title} done={task.doneAt !== null}>
              <Button
                onClick={() =>
                  task.kind === 'quiz'
                    ? startQuiz(dispatch, kid, family, graph.byId.get(task.node)!)
                    : dispatch({ type: 'openOverlay', overlay: { type: 'explain', kid: kid.id, node: task.node } })
                }
              >
                开始
              </Button>
            </TaskRow>
          ))}
        </div>
      )}
      {left === 0 && faded && suggestion(faded, '变暗了，来复习一下', 'star')}
      {left === 0 && next && suggestion(next, '下一颗星', faded ? 'soft' : 'star')}
      <h3>{book.finished ? `${name}学完了！` : name}</h3>
      <div class="star-row" aria-hidden="true">
        {book.nodes.map((node) => (
          <StateIcon key={node.id} state={view.star(node.id).state} />
        ))}
      </div>
      <p class="progress">{progress}</p>
      {book.finished &&
        (later ? (
          <Button variant="star" wide onClick={() => dispatch({ type: 'pickBook', book: later.order })}>
            去看{bookName(later)}
          </Button>
        ) : (
          <Notice tone="good">后面的内容还没加进来，先把变暗的星星复习一下吧。</Notice>
        ))}
      {(shownGrade !== kid.grade || graph.nodes.length === 0) && (
        <Notice>
          {graph.nodes.length === 0 ? '还没有知识点，请家长在“内容”里加。' : `${gradeName(kid.grade)}的知识点还没加进来，先显示到${gradeName(shownGrade)}。`}
        </Notice>
      )}
      <ul class="legend" aria-label="图例">
        {LEGEND.map(({ state, meaning }) => (
          <li key={state}>
            <StateIcon state={state} />
            <span>
              <b>{STATE_LABEL[state]}</b>：{meaning}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
