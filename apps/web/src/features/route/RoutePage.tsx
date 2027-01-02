import { bookOrder, openPlacement, type Family, type Graph, type Kid, type KidView } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { BigStar, Button, Icon, StepRail } from '../../ui/index.ts';
import { prepToday } from '../../usecases/family/prep.ts';
import { keepRoute, todayRoute } from '../../usecases/family/route.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { useSave } from '../common/useSave.tsx';
import { startExplain } from '../explain/start.ts';
import { startPlacementQuiz } from '../placement/start.ts';
import { startPrep } from '../prep/start.ts';
import { startQuiz, startReviewOf } from '../quiz/start.ts';
import { describeStep, headline } from './describe.ts';
import './route.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  /** 提示条，比如有新版本 */
  banners: ComponentChildren;
  dispatch: Dispatch;
}

/** 今天的路线：孩子打开应用先看到的，一眼知道现在做哪一步 */
export function RoutePage({ kid, family, graph, view, banners, dispatch }: Props) {
  const save = useSave();
  const route = todayRoute(kid, family, graph);
  const { steps, current } = route;
  const step = steps[current];
  const learned = (id: string) => view.star(id).state !== 'unlearned';
  const told = steps.map((one) => describeStep(one, graph, learned));
  const now = told[current];
  const left = steps.filter(({ done }) => !done).reduce((sum, { minutes }) => sum + minutes, 0);
  const finished = steps.length > 0 && current < 0;
  const wrong = family.mistakes.filter((one) => one.kid === kid.id && one.fixedAt === null && graph.byId.get(one.node)?.hidden === false).length;
  const title = headline(route);

  useEffect(() => stopSpeaking, []);

  // 出题和第一次朗读都要在这次点按里做，存路线排在后面，写学习记录会等它
  const start = () => {
    if (!step) return;
    void save.run(() => keepRoute(route, kid.id));
    dispatch({ type: 'startStep' });
    const nodes = step.left.map((id) => graph.byId.get(id)!);
    const node = nodes[0]!;
    const open = (at: 'learn' | 'mend') => dispatch({ type: 'openNode', node: node.id, book: bookOrder(node.book), step: at });
    switch (step.kind) {
      case 'placement':
        return startPlacementQuiz(dispatch, kid, graph, openPlacement(family, kid.id)!);
      case 'review':
        return startReviewOf(dispatch, kid, nodes);
      case 'mend':
        return open('mend');
      case 'learn':
        return learned(node.id) ? startQuiz(dispatch, kid, family, node) : open('learn');
      case 'prep':
        return startPrep(dispatch, kid, prepToday(kid, family, graph)!);
      case 'explain':
        return startExplain(dispatch, kid, node);
    }
  };

  const readAloud = () =>
    speak([`${kid.name}，${title}`, ...told.map((one, i) => `第${i + 1}步，${one.title}，${one.about}${steps[i]!.done ? '，做完了' : ''}`), now && `现在做第${current + 1}步，点开始`].filter(Boolean).join('。'));

  return (
    <main class="route-page">
      {banners}
      <nav class="ways" aria-label="去别处看看">
        {kid.grade <= 2 && speechSupported() && steps.length > 0 && (
          <button type="button" onClick={readAloud}>
            <Icon name="sound" />
            听一听
          </button>
        )}
        <button type="button" onClick={() => dispatch({ type: 'goMap' })}>
          <Icon name="constellation" />
          看星图
        </button>
        <button type="button" onClick={() => dispatch({ type: 'goMap', tab: 'mistakes' })}>
          <Icon name="bookmark" />
          我的错题{wrong > 0 && ` ${wrong}`}
        </button>
      </nav>
      <div class="route-body">
        <header>
          <h2>
            {kid.name}，<span>{title}</span>
          </h2>
          {step && <p>{route.startedAt === null ? '一共' : '还剩'}约 {left} 分钟</p>}
        </header>
        {steps.length > 0 && (
          <StepRail label="今天的几步" steps={steps.map(({ done, minutes }, i) => ({ ...told[i]!, state: done ? 'done' : i === current ? 'now' : 'todo', note: done ? '做完了' : i === current ? '现在做这一步' : `约 ${minutes} 分钟` }))} />
        )}
        {step && now && (
          <section class="step-card" aria-label={`第 ${current + 1} 步`}>
            <div>
              <small>第 {current + 1} 步</small>
              <h3>{now.title}</h3>
              <b>{now.about}</b>
              <p>
                {now.how}约 {step.minutes} 分钟。
              </p>
            </div>
            <Button variant="star" onClick={start}>
              {step.kind === 'review' && step.left.length < step.nodes.length ? '接着做' : '开始'}
            </Button>
          </section>
        )}
        {finished && (
          <section class="step-card finished">
            <BigStar />
            <div>
              <h3>辛苦啦，去玩一会儿吧</h3>
              <p>明天再来，会有新的几步。</p>
            </div>
          </section>
        )}
        {steps.length === 0 && (
          <section class="step-card">
            <div>
              <h3>星星都亮着</h3>
              <p>可以去星图上逛逛，想学哪颗就点哪颗。</p>
            </div>
            <Button variant="star" onClick={() => dispatch({ type: 'goMap' })}>
              去看星图
            </Button>
          </section>
        )}
        {save.error}
      </div>
    </main>
  );
}
