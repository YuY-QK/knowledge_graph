import {
  bookOrder, currentTasks, nextBook, nextStar, openPlacement, recentReviews, scopeGrade, type BookProgress, type Explanation, type Family, type Graph, type GraphNode, type Kid, type KidView,
} from '@kg/core';
import { useEffect } from 'preact/hooks';
import { Button, Icon, Mark, Notice, STATE_LABEL, StateIcon, TaskRow, type StateName } from '../../ui/index.ts';
import { waitingFor } from '../../usecases/family/explain.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { isToday } from '../../usecases/family/store.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { bookName, gradeName, waitingLabel } from '../common/describe.ts';
import { startExplain } from '../explain/start.ts';
import { startPlacementQuiz } from '../placement/start.ts';
import { startQuiz } from '../quiz/start.ts';
import './kid.css';

const LEGEND: { state: StateName; meaning: string }[] = [
  { state: 'lit', meaning: '学会了' },
  { state: 'ready', meaning: '学过了' },
  { state: 'dim', meaning: '该复习了' },
  { state: 'unlearned', meaning: '还没开始' },
];

/** 家长评价的结果，说给孩子听 */
function reviewText({ way, review }: Explanation, title: string): string {
  const heard = `家长${way === 'talk' ? '听' : '看'}了你讲的「${title}」：`;
  return heard + (review!.result === 'pass' ? '讲明白了，星星亮起来了！' : '还差一点点，再讲一次吧。');
}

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

/** 小星星一行放几颗：7 到 10 颗里，挑最后一行空得最少的 */
function perRow(total: number): number {
  if (total <= 7) return 7;
  const spare = (columns: number) => (columns - (total % columns)) % columns;
  return [10, 9, 8, 7].reduce((best, columns) => (spare(columns) < spare(best) ? columns : best));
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
  const placement = openPlacement(family, kid.id);
  const left = tasks.filter((task) => task.doneAt === null).length + (placement ? 1 : 0);
  const headline = tasks.length === 0 && !placement ? (book.finished ? '真棒' : '来点亮星星吧') : left > 0 ? `还有 ${left} 个任务` : '今天的任务都做完啦';
  const faded = mostFaded(graph, view);
  const next = nextStar(book, view);
  const later = book.finished ? nextBook(books, book) : undefined;
  const name = bookName(book);
  const total = book.nodes.length;
  const progress = `${book.finished ? `${total} 颗全学会了` : `学会了 ${book.done} 颗，还差 ${total - book.done} 颗`}${book.dim > 0 ? `，其中 ${book.dim} 颗变暗了` : ''}`;
  const titleOf = (id: string) => graph.byId.get(id)!.title;
  const waiting = waitingFor(family, graph, kid.id);
  const reviews = recentReviews(family, kid.id, Date.now()).filter((one) => graph.byId.get(one.node)?.hidden === false);
  const mistakes = view.visible.some((id) => view.openMistakes(id) > 0);
  const shownGrade = scopeGrade(graph, kid.grade);

  useEffect(() => stopSpeaking, []);
  const readAloud = () => {
    const list = tasks
      .filter((task) => task.doneAt === null)
      .map((task) => `${task.kind === 'quiz' ? '做题' : '讲一讲'}，${graph.byId.get(task.node)!.title}。`);
    if (placement) list.unshift('摸底，做几道题，看看你会多少。');
    list.push(...reviews.map((one) => reviewText(one, titleOf(one.node))));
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
      <div class="hello">
        <h2>
          {kid.name}，{headline}
        </h2>
        {kid.grade <= 2 && speechSupported() && (
          <Button variant="soft" onClick={readAloud}>
            <Icon name="sound" />
            听一听
          </Button>
        )}
      </div>
      <div class="home-now">
        {(tasks.length > 0 || placement) && (
          <div>
            {placement && (
              <TaskRow kind="placement" title="做几道题，看看你会多少" done={false}>
                <Button onClick={() => startPlacementQuiz(dispatch, kid, graph, placement)}>{placement.answers.length > 0 ? '接着做' : '开始'}</Button>
              </TaskRow>
            )}
            {tasks.map((task) => (
              <TaskRow key={task.id} kind={task.kind} title={graph.byId.get(task.node)!.title} done={task.doneAt !== null}>
                <Button
                  onClick={() => {
                    const node = graph.byId.get(task.node)!;
                    if (task.kind === 'quiz') startQuiz(dispatch, kid, family, node);
                    else startExplain(dispatch, kid, node);
                  }}
                >
                  开始
                </Button>
              </TaskRow>
            ))}
          </div>
        )}
        {(waiting.length > 0 || reviews.length > 0) && (
          <div class="told">
            {reviews.map((one) => (
              <Notice key={one.id} {...(one.review!.result === 'pass' && { tone: 'good' as const })}>
                {reviewText(one, titleOf(one.node))}
              </Notice>
            ))}
            {waiting.map((one) => (
              <p key={one.id}>
                <Mark tone="explain">讲</Mark>
                <span>
                  <b>{titleOf(one.node)}</b>：讲好了，{waitingLabel(one.way)}
                </span>
              </p>
            ))}
          </div>
        )}
        {left === 0 && faded && suggestion(faded, '变暗了，来复习一下', 'star')}
        {left === 0 && next && suggestion(next, '下一颗星', faded ? 'soft' : 'star')}
      </div>
      <div class="home-book">
        <section class="book-card">
          <h3>{book.finished ? `${name}学完了！` : name}</h3>
          <p class="progress">{progress}</p>
          <div class="bar" aria-hidden="true">
            <i style={{ width: `${(book.done / Math.max(1, total)) * 100}%` }} />
          </div>
          <div class="star-row" aria-hidden="true" style={{ '--per-row': perRow(total) }}>
            {book.nodes.map((node) => (
              <StateIcon key={node.id} state={view.star(node.id).state} />
            ))}
          </div>
        </section>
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
      </div>
      <ul class="legend" aria-label="图例">
        {LEGEND.map(({ state, meaning }) => (
          <li key={state}>
            <StateIcon state={state} />
            <span>
              <b>{STATE_LABEL[state]}</b>：{meaning}
            </span>
          </li>
        ))}
        {mistakes && (
          <li>
            <Mark>1</Mark>
            <span>
              <b>数字</b>：有几道错题
            </span>
          </li>
        )}
        {waiting.length > 0 && (
          <li>
            <Mark tone="explain">讲</Mark>
            <span>
              <b>讲</b>：等家长评价
            </span>
          </li>
        )}
      </ul>
    </div>
  );
}
