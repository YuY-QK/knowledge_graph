import { bookOrder, constellations, currentTasks, MIXED_LEAST, openPlacement, recentReviews, type BookProgress, type Family, type Graph, type GraphNode, type Kid, type KidView } from '@kg/core';
import { useEffect } from 'preact/hooks';
import { Button, Icon, STATE_LABEL, StateIcon, Tabs, type StateName } from '../../ui/index.ts';
import { nextToLearn, prepsOf } from '../../usecases/family/prep.ts';
import { reviewPool } from '../../usecases/family/quiz.ts';
import { isToday } from '../../usecases/family/store.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch, KidTab } from '../app/state.ts';
import { bookName } from '../common/describe.ts';
import { MyMistakes } from './MyMistakes.tsx';
import { MyStars } from './MyStars.tsx';
import { reviewText, Today } from './Today.tsx';
import './kid.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  books: readonly BookProgress[];
  /** 正在看的那一册 */
  book: BookProgress;
  next: GraphNode | undefined;
  tab: KidTab;
  dispatch: Dispatch;
}

const COUNTED: StateName[] = ['lit', 'ready', 'dim'];

/** 孩子首页：上面一直是“我怎么样了”，下面分今天、星星、错题三页 */
export function KidHome({ kid, family, graph, view, books, book, next, tab, dispatch }: Props) {
  const tasks = currentTasks(family, kid.id, isToday).filter((task) => graph.byId.get(task.node)?.hidden === false);
  const placement = openPlacement(family, kid.id);
  const left = tasks.filter((task) => task.doneAt === null).length + (placement ? 1 : 0);
  const headline = tasks.length === 0 && !placement ? (book.finished ? '真棒' : '来点亮星星吧') : left > 0 ? `还有 ${left} 个任务` : '今天的任务都做完啦';
  const preps = prepsOf(kid, family, graph);
  const suggested = nextToLearn(book, view, preps);
  const pool = reviewPool(kid.id, family, graph, view);
  const total = book.nodes.length;
  const share = total === 0 ? 0 : (book.done / total) * 100;
  const name = bookName(book);
  const parts = [
    ...(total === 0 ? ['这一册的还没加进来'] : book.finished ? [`${total} 颗全学会了`] : [`学会了 ${book.done} 颗`, `还差 ${total - book.done} 颗`]),
  ];
  const progress = parts.map((part, i) => (i < parts.length - 1 ? `${part}，` : part));
  const talks = kid.grade <= 2 && speechSupported();
  const states = graph.nodes.map(({ id }) => view.star(id).state);
  const mistakes = family.mistakes.filter((one) => one.kid === kid.id && graph.byId.get(one.node)?.hidden === false);
  const open = mistakes.filter((one) => one.fixedAt === null).length;
  const formed = books.flatMap((one) => constellations(one, view)).filter(({ finished }) => finished).length;
  const goTo = (node: string, step?: 'learn' | 'mend') =>
    dispatch({ type: 'openNode', node, book: bookOrder(graph.byId.get(node)!.book), ...(step && { step }) });

  useEffect(() => stopSpeaking, []);
  const readAloud = () => {
    const titleOf = (id: string) => graph.byId.get(id)!.title;
    const list = tasks.filter((task) => task.doneAt === null).map((task) => `${task.kind === 'quiz' ? '做题' : '讲一讲'}，${titleOf(task.node)}。`);
    if (pool.length >= MIXED_LEAST) list.unshift(`今天的复习，有${pool.length}颗星该复习了，混着做几道题。`);
    if (placement) list.unshift('摸底，做几道题，看看你会多少。');
    list.push(...recentReviews(family, kid.id, Date.now()).filter((one) => graph.byId.get(one.node)?.hidden === false).map((one) => reviewText(one, titleOf(one.node))));
    if (left === 0 && view.today[0] !== undefined && pool.length < MIXED_LEAST) list.push(`今天该复习${titleOf(view.today[0])}了。`);
    if (left === 0 && suggested) list.push(`下一颗星是${suggested.title}。`);
    const ahead = preps.filter((prep) => prep.doneAt === null);
    if (ahead.length > 0) list.push(`要预习的：${ahead.map((prep) => titleOf(prep.node)).join('，')}。`);
    if (open > 0) list.push(`有 ${open} 道错题等你补上。`);
    speak(`${kid.name}，${headline}。${list.join('')}${name}，${progress.join('')}。`);
  };

  return (
    <div class="kid-home">
      <Button variant="star" wide onClick={() => dispatch({ type: 'goRoute' })}>
        <Icon name="star" />
        回今天的路线
      </Button>
      <header class={talks ? 'me talks on-night' : 'me on-night'}>
        <div class="ring" style={{ '--share': `${share}%` }} aria-hidden="true">
          <i>{[...kid.name][0]}</i>
        </div>
        <h2 aria-label={`${kid.name}，${headline}`}>
          {kid.name}，<span>{headline}</span>
        </h2>
        <p>
          <b>{name}</b>
          {progress.map((part) => (
            <span key={part}>{part}</span>
          ))}
        </p>
        {talks && (
          <button type="button" class="listen" onClick={readAloud}>
            <Icon name="sound" />
            听一听
          </button>
        )}
        <div class="tiles">
          {COUNTED.map((state) => {
            const count = states.filter((one) => one === state).length;
            return (
              <button type="button" key={state} disabled={count === 0} aria-label={`${STATE_LABEL[state]} ${count} 颗，在列表里看`} onClick={() => dispatch({ type: 'showMap', view: 'grid', filter: state })}>
                <StateIcon state={state} />
                <b>{count}</b>
                <small>{STATE_LABEL[state]}</small>
              </button>
            );
          })}
          <button type="button" class={open > 0 ? 'wrong' : ''} aria-label={`错题 ${open} 道，去看看`} onClick={() => dispatch({ type: 'kidTab', tab: 'mistakes' })}>
            <Icon name="bookmark" />
            <b>{open}</b>
            <small>错题</small>
          </button>
        </div>
        <button type="button" class="my-album" aria-label={`我的星座册，连成了 ${formed} 个`} onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'constellations', kid: kid.id } })}>
          <Icon name="constellation" />
          <b>我的星座册</b>
          <small>连成了 {formed} 个</small>
          <Icon name="go" />
        </button>
      </header>
      <Tabs
        label="我的"
        value={tab}
        onChange={(to) => dispatch({ type: 'kidTab', tab: to })}
        tabs={[
          { value: 'today', label: '今天' },
          { value: 'stars', label: '星星' },
          { value: 'mistakes', label: '错题', count: open, about: '道没订正' },
        ]}
      />
      {tab === 'today' && (
        <Today kid={kid} family={family} graph={graph} view={view} books={books} book={book} next={suggested} tasks={tasks} preps={preps} pool={pool} placement={placement} busy={left > 0} goTo={goTo} dispatch={dispatch} />
      )}
      {tab === 'stars' && <MyStars graph={graph} view={view} books={books} book={book} next={next} goTo={goTo} dispatch={dispatch} />}
      {tab === 'mistakes' && <MyMistakes kid={kid} family={family} graph={graph} view={view} mistakes={mistakes} goTo={goTo} dispatch={dispatch} />}
    </div>
  );
}
