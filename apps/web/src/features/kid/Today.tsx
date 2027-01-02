import {
  MIXED_EACH, MIXED_LEAST, MIXED_NODES, nextBook, recentReviews, recentStudy, scopeGrade, tellingLevel, type BookProgress, type Explanation, type Family, type Graph, type GraphNode, type Kid, type KidView, type Placement, type Prep, type Task,
} from '@kg/core';
import { Button, Mark, NodeChip, Notice, StateIcon, TaskRow } from '../../ui/index.ts';
import { waitingFor } from '../../usecases/family/explain.ts';
import { hasQuiz, quizSize } from '../../usecases/family/quiz.ts';
import { localDay } from '../../usecases/family/store.ts';
import type { Dispatch } from '../app/state.ts';
import { bookName, gradeName, waitingLabel } from '../common/describe.ts';
import { startExplain } from '../explain/start.ts';
import { startPlacementQuiz } from '../placement/start.ts';
import { prepNote, startPrep } from '../prep/start.ts';
import { startQuiz, startReview } from '../quiz/start.ts';

const DAY = 86_400_000;
const WEEKDAY = '日一二三四五六';
/** 这几天点亮的最多列几个 */
const MAX_LIT = 4;

/** 家长评价的结果，说给孩子听 */
export function reviewText({ way, review }: Explanation, title: string): string {
  const heard = `家长${way === 'talk' ? '听' : '看'}了你讲的「${title}」：`;
  return heard + { fluent: '讲得很熟练，星星亮起来了！', basic: '讲明白了，星星亮起来了！', weak: '还差一点点，再讲一次吧。' }[tellingLevel(review!)];
}

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  books: readonly BookProgress[];
  book: BookProgress;
  next: GraphNode | undefined;
  tasks: readonly Task[];
  /** 还没上课的预习 */
  preps: readonly Prep[];
  /** 该复习的知识点，最该先做的在前 */
  pool: readonly GraphNode[];
  placement: Placement | undefined;
  /** 还有任务没做完；做完了才提别的建议 */
  busy: boolean;
  goTo: (node: string) => void;
  dispatch: Dispatch;
}

/** 今天：该做的、家长说了什么、接着点哪颗、这一周学了几天 */
export function Today({ kid, family, graph, view, books, book, next, tasks, preps, pool, placement, busy, goTo, dispatch }: Props) {
  const titleOf = (id: string) => graph.byId.get(id)!.title;
  const waiting = waitingFor(family, graph, kid.id);
  const reviews = recentReviews(family, kid.id, Date.now()).filter((one) => graph.byId.get(one.node)?.hidden === false);
  const mixed = pool.length >= MIXED_LEAST;
  const count = Math.min(pool.length, MIXED_NODES);
  const questions = pool.slice(0, count).reduce((sum, node) => sum + quizSize(node, MIXED_EACH), 0);
  // 有混合复习时，该复习的都在里面，不再单提一颗
  const due = mixed || view.today[0] === undefined ? undefined : graph.byId.get(view.today[0]);
  const later = book.finished ? nextBook(books, book) : undefined;
  const shownGrade = scopeGrade(graph, kid.grade);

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
        <Button variant={variant} wide onClick={() => (quiz ? startQuiz(dispatch, kid, family, node) : goTo(node.id))}>
          {state === 'dim' ? '复习一下' : quiz ? '去点亮它' : '去看看'}
        </Button>
      </section>
    );
  };

  return (
    <div class="home-page today" role="tabpanel" aria-label="今天">
      {mixed && (
        <section class="next-star star" aria-label="今天的复习">
          <StateIcon state="dim" />
          <div>
            <p>{pool.length > count ? `有 ${pool.length} 颗星该复习了，这次先做 ${count} 颗` : `有 ${count} 颗星该复习了`}</p>
            <b>今天的复习</b>
          </div>
          <Button variant="star" wide onClick={() => startReview(dispatch, kid, family, graph)}>
            混着做 {questions} 道题
          </Button>
        </section>
      )}
      {(tasks.length > 0 || placement) && (
        <div class="home-tasks">
          {placement && (
            <TaskRow kind="placement" title="做几道题，看看你会多少" done={false}>
              <Button onClick={() => startPlacementQuiz(dispatch, kid, graph, placement)}>{placement.answers.length > 0 ? '接着做' : '开始'}</Button>
            </TaskRow>
          )}
          {tasks.map((task) => (
            <TaskRow key={task.id} kind={task.kind} title={titleOf(task.node)} done={task.doneAt !== null}>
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
      {preps.length > 0 && (
        <section class="home-preps" aria-label="预习">
          <h3>
            预习<small>还没上课，一天看一个就好</small>
          </h3>
          {preps.map((prep) => (
            <TaskRow key={prep.id} kind="prep" title={titleOf(prep.node)} note={prepNote(prep)} done={false}>
              <Button variant="soft" aria-label={`${prep.doneAt === null ? '开始预习' : '再看看'}：${titleOf(prep.node)}`} onClick={() => startPrep(dispatch, kid, prep)}>
                {prep.doneAt === null ? '开始' : '再看看'}
              </Button>
            </TaskRow>
          ))}
        </section>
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
      {!busy && due && suggestion(due, '今天该复习它了', 'star')}
      {!busy && next && suggestion(next, '下一颗星', due || mixed ? 'soft' : 'star')}
      {book.finished && (
        <section class="next-star star">
          <StateIcon state="lit" />
          <div>
            <p>{later ? '接着往上走' : '每天复习几颗，就不会忘'}</p>
            <b>{bookName(book)}学完了！</b>
          </div>
          {later && (
            <Button variant="star" wide onClick={() => dispatch({ type: 'pickBook', book: later.order })}>
              去看{bookName(later)}
            </Button>
          )}
        </section>
      )}
      {(shownGrade !== kid.grade || graph.nodes.length === 0) && (
        <Notice>
          {graph.nodes.length === 0 ? '还没有知识点，请家长在“内容”里加。' : `${gradeName(kid.grade)}的知识点还没加进来，先从${gradeName(shownGrade)}开始。`}
        </Notice>
      )}
      <Week kid={kid} family={family} graph={graph} view={view} goTo={goTo} />
    </div>
  );
}

/** 最近七天：哪天学了，点亮了哪几颗 */
function Week({ kid, family, graph, view, goTo }: Pick<Props, 'kid' | 'family' | 'graph' | 'view' | 'goTo'>) {
  const now = Date.now();
  const days = Array.from({ length: 7 }, (_, i) => now - (6 - i) * DAY);
  const study = recentStudy(family.events.filter((event) => event.kid === kid.id), days.map(localDay));
  const active = study.times.filter((times) => times > 0).length;
  const lit = study.lit.filter((id) => graph.byId.get(id)?.hidden === false);
  return (
    <section class="week" aria-label="最近七天">
      <h3>
        最近七天
        <small>{active === 0 ? '还没有学，今天来点亮一颗吧' : `学了 ${active} 天${lit.length > 0 ? `，点亮 ${lit.length} 颗` : ''}`}</small>
      </h3>
      <ol>
        {days.map((day, i) => {
          const times = study.times[i]!;
          const name = i === 6 ? '今天' : `周${WEEKDAY[new Date(day).getDay()]}`;
          return (
            <li key={day} class={times > 0 ? 'on' : undefined}>
              <StateIcon state={times > 0 ? 'lit' : 'unlearned'} />
              <span aria-hidden="true">{i === 6 ? '今天' : WEEKDAY[new Date(day).getDay()]}</span>
              <span class="sr">
                {name}，{times > 0 ? `学了 ${times} 次` : '没有学'}
              </span>
            </li>
          );
        })}
      </ol>
      {lit.length > 0 && (
        <div class="chips">
          {lit.slice(0, MAX_LIT).map((id) => (
            <NodeChip key={id} state={view.star(id).state} label={graph.byId.get(id)!.title} onClick={() => goTo(id)} />
          ))}
        </div>
      )}
    </section>
  );
}
