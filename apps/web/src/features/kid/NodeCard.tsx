import { bookOrder, everLit, waitingExplanations, type Family, type Graph, type GraphNode, type Kid, type KidView } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Icon, StateIcon, Steps } from '../../ui/index.ts';
import { findLab } from '../../usecases/content/labs.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { prepsOf } from '../../usecases/family/prep.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch, Step } from '../app/state.ts';
import { bookName, describeStar, waitingLabel } from '../common/describe.ts';
import { startExplain } from '../explain/start.ts';
import { prepNote, startPrep } from '../prep/start.ts';
import { startQuiz } from '../quiz/start.ts';
import { lessonAloud } from './aloud.ts';
import { drillOf } from './Drill.tsx';
import { Learn } from './Learn.tsx';
import { Mend } from './Mend.tsx';
import { Practice } from './Practice.tsx';
import { Tell } from './Tell.tsx';
import './kid.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  /** 星图上画着的知识点；前置和后续只列这些 */
  shown: readonly string[];
  /** 同一册里下一颗要点亮的 */
  next: GraphNode | undefined;
  node: GraphNode;
  /** 自己点开的那一步；null 表示按星星的状态来 */
  step: Step | null;
  showRoots: boolean;
  /** 从今天的路线来的，返回也回到路线 */
  onRoute: boolean;
  dispatch: Dispatch;
  /** 家长模式：替换掉孩子的操作按钮，也不显示“听一听” */
  parent?: {
    /** 放在状态旁边，哪一步都看得到 */
    head: ComponentChildren;
    /** 这一步能做的事 */
    actions: (step: Step) => ComponentChildren;
    /** 每条根源下面的 */
    rootActions: (node: string) => ComponentChildren;
  };
}

/** 知识卡片：学、做、练、讲、补五步，一次只看一步 */
export function NodeCard({ kid, family, graph, view, shown, next, node, step: picked, showRoots, onRoute, dispatch, parent }: Props) {
  const star = view.star(node.id);
  const quiz = hasQuiz(node);
  const mistakes = view.openMistakes(node.id);
  /** 布置了预习、还没上课的 */
  const prep = prepsOf(kid, family, graph).find((one) => one.node === node.id);
  const status = prep ? (prep.doneAt === null ? '要预习的，还没上课' : `${prepNote(prep)}。上完课再点亮`) : describeStar(star, { canQuiz: quiz, pass: family.rules.pass, mistakes });
  const waiting = waitingExplanations(family, kid.id).find((one) => one.node === node.id);
  const lab = findLab(node.lab);
  /** 英语、语文没有操作台，“做”是听读拼、写字、背诗 */
  const drill = lab ? null : drillOf(node);
  const hands = lab !== undefined || drill !== null;
  const drillIcon = node.chars ? 'pencil' : 'sound';
  const openHands = (label: string, forKid: boolean) => (
    <Button
      variant={!forKid || tried ? 'soft' : 'star'}
      wide={forKid}
      onClick={() => {
        setTried(true);
        dispatch({ type: 'openOverlay', overlay: lab ? { type: 'lab', lab: lab.id } : { type: 'drill', node: node.id, ...(forKid && { kid: kid.id }) } });
      }}
    >
      {forKid && <Icon name={lab ? 'hand' : drillIcon} />}
      {label}
    </Button>
  );
  const handsLabel = lab ? (lab.phet ? '打开实验' : '打开操作台') : (drill?.name ?? '');
  /** 这次打开过操作台了，接着就该去做题 */
  const [tried, setTried] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  // 从别处点“找根源”过来，到“补”；该复习的是学过的，直接去练
  const step = picked && (picked !== 'do' || hands) ? picked : showRoots ? 'mend' : star.state === 'dim' && quiz ? 'practice' : 'learn';

  // 从卡片里跳到别的知识点、换一步看时，回到卡片开头
  useEffect(() => {
    heading.current!.closest('.panel')?.scrollTo(0, 0);
    // 点亮以后也回到开头，看得到状态变了
  }, [star.state, step]);
  useEffect(() => stopSpeaking, []);

  const go = (to: Step) => dispatch({ type: 'pickStep', step: to });
  const passed = (explained: boolean) =>
    family.events.some((event) => event.kid === kid.id && event.node === node.id && event.effect.type === 'pass' && event.id.startsWith('explain-') === explained);

  const readAloud = () => speak(lessonAloud(node, status));

  const doQuiz = (label: string, variant: 'star' | 'soft' = 'star') => (
    <Button variant={variant} wide onClick={() => startQuiz(dispatch, kid, family, node)}>
      {label}
    </Button>
  );
  const move = (label: string, to: Step, variant: 'star' | 'soft' = 'star') => (
    <Button variant={variant} wide onClick={() => go(to)}>
      {label}
    </Button>
  );
  const nextStar = next && (
    <Button variant="star" wide onClick={() => dispatch({ type: 'openNode', node: next.id, book: bookOrder(next.book) })}>
      下一颗：{next.title}
    </Button>
  );
  const quizLabel = { unlearned: '我学会了，来点亮', ready: '做题，点亮它', dim: '复习一下', lit: '再练一次' }[star.state];

  /** 一直贴在面板底部：这一步最该做的事，做完接着去哪 */
  const main = () => {
    const after = quiz ? move('去做题', 'practice', tried ? 'star' : 'soft') : move('去讲一讲', 'tell', tried ? 'star' : 'soft');
    switch (step) {
      case 'learn':
        if (prep) {
          return (
            <Button variant={prep.doneAt === null ? 'star' : 'soft'} wide onClick={() => startPrep(dispatch, kid, prep)}>
              {prep.doneAt === null ? '开始预习' : '再预习一遍'}
            </Button>
          );
        }
        if (hands) return move(lab ? '看懂了，去动手' : `看懂了，去${drill?.about}`, 'do');
        return quiz ? move('看懂了，去做题', 'practice') : move('看懂了，去讲一讲', 'tell');
      case 'do':
        return (
          <div class="pair">
            {openHands(tried ? (lab ? '再玩一次' : '再来一遍') : handsLabel, true)}
            {after}
          </div>
        );
      case 'practice':
        if (!quiz) return move('去讲一讲', 'tell');
        return star.state === 'lit' ? (
          <>
            {nextStar}
            {doQuiz(quizLabel, nextStar ? 'soft' : 'star')}
          </>
        ) : (
          doQuiz(quizLabel)
        );
      case 'tell':
        return (
          <Button variant="star" wide disabled={waiting !== undefined} onClick={() => startExplain(dispatch, kid, node)}>
            {waiting ? waitingLabel(waiting.way) : '开始讲'}
          </Button>
        );
      case 'mend':
        if (star.state === 'lit' && mistakes === 0) return nextStar ?? null;
        return quiz ? doQuiz(mistakes > 0 ? '再做几道，补上它' : quizLabel) : move('去讲一讲', 'tell');
    }
  };
  const foot = parent ? null : main();

  return (
    <article class="node-card">
      <div class="card-top">
        <Button variant="text" onClick={() => dispatch({ type: onRoute ? 'goRoute' : 'goHome' })}>
          <Icon name="back" />
          {onRoute ? '回路线' : '返回'}
        </Button>
        {parent
          ? parent.head
          : kid.grade <= 2 &&
            speechSupported() && (
              <Button variant="soft" onClick={readAloud}>
                <Icon name="sound" />
                听一听
              </Button>
            )}
      </div>
      <h2 ref={heading}>{node.title}</h2>
      <p class="book">
        课本：{bookName(node.book)}
        {node.book.unit && ` · ${node.book.unit}`}
      </p>
      <p class={`status ${star.state}`}>
        <StateIcon state={star.state} />
        <span>{status}</span>
      </p>
      <Steps
        label="分几步学"
        value={step}
        onChange={go}
        steps={[
          { value: 'learn', name: '学', about: '看懂' },
          ...(hands ? [{ value: 'do' as const, name: '做', about: drill?.about ?? '动手' }] : []),
          { value: 'practice', name: '练', about: '做题', done: passed(false) },
          { value: 'tell', name: '讲', about: '讲明白', done: passed(true) },
          { value: 'mend', name: '补', about: '补漏', count: mistakes },
        ]}
      />
      <div class="step-body" role="tabpanel">
        {step === 'learn' && <Learn node={node} />}
        {step === 'do' && (
          <section class="bench">
            <i aria-hidden="true">
              <Icon name={lab ? 'hand' : drillIcon} />
            </i>
            <h3>{lab ? lab.title : drill?.title}</h3>
            <p>{lab ? '拖一拖、点一点，自己动手试出来。不算对错，想试几次都行。' : drill?.text}</p>
            {parent && openHands(handsLabel, false)}
          </section>
        )}
        {step === 'practice' && <Practice node={node} family={family} known={everLit(view, node.id)} />}
        {step === 'tell' && <Tell kid={kid} node={node} family={family} waiting={waiting} />}
        {step === 'mend' && (
          <Mend kid={kid} family={family} graph={graph} view={view} shown={shown} node={node} showRoots={showRoots} dispatch={dispatch} {...(parent && { rootActions: parent.rootActions })}>
            {parent && <div class="actions pairs">{parent.actions(step)}</div>}
          </Mend>
        )}
        {parent && step !== 'mend' && <div class="actions pairs">{parent.actions(step)}</div>}
      </div>
      {foot && <div class="actions main">{foot}</div>}
    </article>
  );
}
