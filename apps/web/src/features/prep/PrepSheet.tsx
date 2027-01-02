import { bookOrder, type Family, type Graph, type Kid, type Option, type Prep, type Question } from '@kg/core';
import { isTyped } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Checkbox, Choices, Field, Icon, Notice, RichText, Sheet, StateIcon, Steps, TaskRow } from '../../ui/index.ts';
import { findLab } from '../../usecases/content/labs.ts';
import { canTry, checkBefore, keepDoubt, loadDoubt, storePrep, tryQuestions } from '../../usecases/family/prep.ts';
import { kidView } from '../../usecases/family/store.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { describeReason } from '../common/describe.ts';
import { drawOption } from '../common/Drawing.tsx';
import { useSave } from '../common/useSave.tsx';
import { lessonAloud } from '../kid/aloud.ts';
import { ChineseDrill } from '../kid/ChineseDrill.tsx';
import { Drill, drillOf } from '../kid/Drill.tsx';
import { Learn } from '../kid/Learn.tsx';
import { LabSheet } from '../lab/LabSheet.tsx';
import { Ask, Write } from '../quiz/Ask.tsx';
import { autoRead, readQuestion, startQuiz } from '../quiz/start.ts';
import '../kid/kid.css';
import '../quiz/quiz.css';
import './prep.css';

type Step = 'mend' | 'learn' | 'do' | 'try' | 'ask';
const MAX_DOUBT = 100;

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  prep: Prep;
  onRoute: boolean;
  /** 预习完了关掉 */
  onFinish: () => void;
  dispatch: Dispatch;
}

/** 预习一个知识点：先补前面的、看讲解、动手、试一两道、写下哪里没看懂。对错不存，星星不变 */
export function PrepSheet({ kid, family, graph, prep, onRoute, onFinish, dispatch }: Props) {
  const node = graph.byId.get(prep.node)!;
  const lab = findLab(node.lab);
  const drill = lab ? null : drillOf(node);
  const hands = lab !== undefined || drill !== null;
  // 打开时定下来，不在眼前变
  const [mend] = useState(() => checkBefore(kid, graph, [node.id]).mend);
  const [step, setStep] = useState<Step>(mend.length > 0 && prep.doneAt === null ? 'mend' : 'learn');
  /** 真做过的几步，打上勾；跳过的不打 */
  const [passed, setPassed] = useState<ReadonlySet<Step>>(new Set());
  const [bench, setBench] = useState(false);
  const [tries, setTries] = useState<Question[] | null>(null);
  const [turn, setTurn] = useState(0);
  const [chosen, setChosen] = useState<Option | null>(null);
  const [text, setText] = useState(prep.doubt);
  const [sent, setSent] = useState<string | null>(null);
  const typed = useRef(false);
  const top = useRef<HTMLDivElement>(null);
  const save = useSave();

  useEffect(() => stopSpeaking, []);
  // 换一步、换一题，回到开头
  useEffect(() => {
    top.current?.closest('dialog')?.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  }, [step, turn, sent, bench]);
  useEffect(() => {
    void loadDoubt(kid.id, node.id).catch(() => '').then((draft) => {
      if (draft !== '' && !typed.current) setText(draft);
    });
  }, []);

  const close = () => dispatch({ type: 'closeOverlay' });
  const view = kidView(kid);
  const titleOf = (id: string) => graph.byId.get(id)!.title;

  const steps: { value: Step; name: string; about: string }[] = [
    ...(mend.length > 0 ? [{ value: 'mend' as const, name: '补', about: '先补' }] : []),
    { value: 'learn', name: '看', about: '看讲解' },
    ...(hands ? [{ value: 'do' as const, name: '做', about: drill?.about ?? '动手' }] : []),
    ...(canTry(node) ? [{ value: 'try' as const, name: '试', about: '试一试' }] : []),
    { value: 'ask', name: '问', about: '哪里没懂' },
  ];

  /** 出题和第一次读题都要在点按里做 */
  const go = (to: Step) => {
    stopSpeaking();
    if (to === 'try') {
      const set = tries ?? tryQuestions(node);
      if (!tries) setTries(set);
      if (set[turn] && !chosen) readQuestion(kid, set[turn]);
    }
    setStep(to);
  };
  const next = (label: string, { variant = 'star', did = true }: { variant?: 'star' | 'soft'; did?: boolean } = {}) => {
    const to = steps[steps.findIndex(({ value }) => value === step) + 1]!.value;
    return (
      <Button
        variant={variant}
        wide
        onClick={() => {
          if (did) setPassed(new Set([...passed, step]));
          go(to);
        }}
      >
        {label}
      </Button>
    );
  };
  /** 接着去哪一步 */
  const onward = { mend: '', learn: '', do: '去动手', try: '试一试', ask: '最后一步' }[steps[steps.findIndex(({ value }) => value === step) + 1]?.value ?? 'ask'];

  const answer = (option: Option) => {
    setChosen(option);
    if (autoRead(kid)) speak(option.correct ? '试对了' : `正确答案是 ${tries![turn]!.options.find(({ correct }) => correct)!.value}`);
  };
  const nextTry = () => {
    setTurn(turn + 1);
    setChosen(null);
    readQuestion(kid, tries![turn + 1]!);
  };

  const doubt = text.trim();
  const write = (value: string) => {
    typed.current = true;
    setText(value);
    keepDoubt(kid.id, node.id, value).catch(() => {});
  };
  /** 勾讲解里的一块，就是把它的名字写进那句话里 */
  const quote = (title: string) => `“${title}”`;
  const tick = (title: string, on: boolean) => write(on ? `${quote(title)} ${text}`.trim() : text.replace(quote(title), '').trim());
  const submit = async () => {
    if (!(await save.run(() => storePrep(kid.id, node.id, doubt)))) return;
    setSent(doubt);
    if (autoRead(kid)) speak(doubt === '' ? '预习好了。' : '预习好了，上课带着问题去听。');
  };

  if (bench) {
    const leave = () => {
      setBench(false);
      setPassed(new Set([...passed, 'do']));
    };
    if (lab) return <LabSheet lab={lab} onClose={leave} />;
    const Practice = node.chars || node.recite ? ChineseDrill : Drill;
    return <Practice node={node} onClose={leave} />;
  }

  if (sent !== null) {
    return (
      <Sheet title={`预习 · ${node.title}`} onClose={onFinish}>
        <div class="quiz-end">
          <h3 tabIndex={-1} ref={top}>
            预习好了！
          </h3>
          {sent !== '' && <Notice title="上课带着这个去听">{sent}</Notice>}
          <p>{sent === '' ? '上课听听老师怎么讲，和你想的一样不一样。' : '听完了还不懂，就举手问老师。'}</p>
          <p>上完课，请家长点“学过了”，就能做题点亮它。</p>
          <div class="quiz-buttons">
            <Button variant="star" wide onClick={onFinish}>
              {onRoute ? '接着走今天的路线' : '好的'}
            </Button>
          </div>
        </div>
      </Sheet>
    );
  }

  const question = tries?.[turn];
  const last = tries !== null && turn === tries.length - 1;
  const mendOne = (id: string) => {
    const target = graph.byId.get(id)!;
    if (view.star(id).state !== 'unlearned' && canTry(target)) return startQuiz(dispatch, kid, family, target);
    close();
    dispatch({ type: 'openNode', node: id, book: bookOrder(target.book), step: 'learn' });
  };

  const body = () => {
    switch (step) {
      case 'mend':
        return (
          <>
            <p class="summary">学「{node.title}」要用到{mend.length > 1 ? '它们' : '它'}，先补一补，看新的就轻松多了。</p>
            <div>
              {mend.map(({ id, reasons }, i) => (
                <TaskRow key={id} kind={<StateIcon state={view.star(id).state} />} title={titleOf(id)} note={reasons.map((reason) => describeReason(reason, titleOf)).join('，')} done={false}>
                  <Button variant={i === 0 ? 'star' : 'soft'} aria-label={`去补：${titleOf(id)}`} onClick={() => mendOne(id)}>
                    去补
                  </Button>
                </TaskRow>
              ))}
            </div>
          </>
        );
      case 'learn':
        return (
          <>
            {kid.grade <= 2 && speechSupported() && (
              <Button variant="soft" onClick={() => speak(lessonAloud(node, '预习'))}>
                <Icon name="sound" />
                听一听
              </Button>
            )}
            <Learn node={node} />
          </>
        );
      case 'do':
        return (
          <section class="bench">
            <i aria-hidden="true">
              <Icon name={lab ? 'hand' : node.chars ? 'pencil' : 'sound'} />
            </i>
            <h3>{lab ? lab.title : drill?.title}</h3>
            <p>{lab ? '拖一拖、点一点，自己动手试出来。不算对错，想试几次都行。' : drill?.text}</p>
          </section>
        );
      case 'try':
        return question ? (
          <div class="quiz">
            <p class="turn">
              <b>第 {turn + 1} 题</b>
              <span>共 {tries!.length} 题，试试就好，不算对错</span>
            </p>
            <Ask question={question} kid={kid} heading={null} />
            {isTyped(question) ? (
              <Write key={turn} question={question} kid={kid} result={chosen && chosen.correct} canSkip onAnswer={answer} />
            ) : (
              <Choices key={turn} draw={drawOption} options={question.options} picked={chosen && question.options.indexOf(chosen)} onPick={(i) => answer(question.options[i]!)} />
            )}
            <div aria-live="polite">
              {chosen && (
                <Notice tone={chosen.correct ? 'good' : 'normal'}>
                  <b>{chosen.correct ? '试对了！' : <>正确答案是 <RichText text={question.options.find(({ correct }) => correct)!.value} /></>}</b>
                  {!chosen.correct && <RichText text={chosen.hint ?? question.hint ?? '还没上课呢，没关系，上课再听。'} />}
                </Notice>
              )}
            </div>
          </div>
        ) : (
          <Notice>这次没有出出题来，直接到最后一步吧。</Notice>
        );
      case 'ask':
        return (
          <div class="doubt">
            <h3>哪里没看懂？上课带着去听</h3>
            {node.lesson && node.lesson.length > 0 && (
              <div class="doubt-parts" role="group" aria-label="讲解里没看懂的">
                {node.lesson.map(({ title }) => (
                  <Checkbox
                    key={title}
                    label={title}
                    checked={text.includes(quote(title))}
                    onChange={(on) => tick(title, on)}
                  />
                ))}
              </div>
            )}
            <Field label={`写一句想问的${kid.grade <= 2 ? '，可以请家长帮你写' : ''}。都看懂了就不用写`}>
              {(control) => (
                <textarea
                  {...control}
                  rows={2}
                  maxLength={MAX_DOUBT}
                  value={text}
                  onInput={(event) => write(event.currentTarget.value)}
                />
              )}
            </Field>
          </div>
        );
    }
  };

  const foot = () => {
    switch (step) {
      case 'mend':
        return next('直接看新的', { variant: 'soft', did: false });
      case 'learn':
        return next(`看完了，${onward}`);
      case 'do':
        return (
          <div class="pair">
            <Button variant={passed.has('do') ? 'soft' : 'star'} wide onClick={() => setBench(true)}>
              {passed.has('do') ? '再玩一次' : lab ? (lab.phet ? '打开实验' : '打开操作台') : drill?.name}
            </Button>
            {next(onward, { variant: passed.has('do') ? 'star' : 'soft', did: passed.has('do') })}
          </div>
        );
      case 'try':
        if (question && !chosen) return next('先不试了', { variant: 'soft', did: false });
        return question && !last ? (
          <Button variant="star" wide onClick={nextTry}>
            下一题
          </Button>
        ) : (
          next('试完了，最后一步')
        );
      case 'ask':
        return (
          <Button variant="star" wide disabled={save.busy} onClick={() => void submit()}>
            {doubt === '' ? '都看懂了，预习好了' : '记下来，预习好了'}
          </Button>
        );
    }
  };

  return (
    <Sheet title={`预习 · ${node.title}`} closeOnBackdrop={false} onClose={close}>
      <div class="node-card prep" tabIndex={-1} ref={top}>
        <Steps label="预习分几步" value={step} onChange={go} steps={steps.map((one) => ({ ...one, done: passed.has(one.value) }))} />
        <div class="step-body" role="tabpanel">
          {body()}
        </div>
      </div>
      <div class="sheet-foot">
        {save.error}
        {foot()}
      </div>
    </Sheet>
  );
}
