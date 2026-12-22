import type { Family, Graph, Kid, QuizOutcome, WrongAnswer } from '@kg/core';
import type { QuizSet } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Choices, Dots, Figure, Notice, RichText, Sheet } from '../../ui/index.ts';
import { describeWrong, leaveQuiz, submitQuiz } from '../../usecases/family/quiz.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { SaveFailed } from '../common/useSave.tsx';
import { Result } from './Result.tsx';
import { autoRead, broken, newQuiz } from './start.ts';
import './quiz.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  node: string;
  /** 打开弹层的那次点按里出好的题 */
  set: QuizSet;
  dispatch: Dispatch;
}

type Phase =
  | { type: 'asking' }
  | { type: 'saving' }
  /** closing：是点关闭时存的 */
  | { type: 'failed'; closing: boolean }
  | { type: 'result'; outcome: QuizOutcome };

export function Quiz({ kid, family, graph, node: id, set: first, dispatch }: Props) {
  const node = graph.byId.get(id)!;
  const [set, setSet] = useState(first);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [wrong, setWrong] = useState<WrongAnswer[]>([]);
  const [phase, setPhase] = useState<Phase>({ type: 'asking' });
  const answered = useRef(false);
  const saving = useRef(false);
  const question = useRef<HTMLParagraphElement>(null);
  const after = useRef<HTMLDivElement>(null);

  const total = set.questions.length;
  const current = set.questions[index];
  const young = kid.grade <= 2;
  const bad = broken(set);
  const done = !bad && results.length === total;
  const close = () => dispatch({ type: 'closeOverlay' });

  useEffect(() => stopSpeaking, []);
  useEffect(() => question.current?.focus({ preventScroll: true }), [set, index]);
  useEffect(() => {
    if (picked !== null) after.current?.querySelector('button')?.focus();
  }, [picked]);

  /** 做完了存整次；中途关掉只记做错的。存失败时答案都留着，可以再存 */
  const save = async (closing: boolean) => {
    if (saving.current) return;
    saving.current = true;
    setPhase({ type: 'saving' });
    try {
      const quiz = { kid: kid.id, node: id, wrong };
      if (done) {
        const outcome = await submitQuiz({ ...quiz, total });
        if (outcome.passed) dispatch({ type: 'justLit', node: id });
        if (closing) return close();
        setPhase({ type: 'result', outcome });
        if (autoRead(kid)) speak(outcome.passed ? `太棒了，${node.title}亮起来了` : `答对了${total - wrong.length}道，再来一次吧`);
      } else {
        await leaveQuiz(quiz);
        close();
      }
    } catch {
      setPhase({ type: 'failed', closing });
    } finally {
      saving.current = false;
    }
  };

  const requestClose = () => {
    if (saving.current) return;
    if (phase.type === 'result' || (!done && wrong.length === 0)) return close();
    void save(true);
  };

  const pick = (choice: number) => {
    if (answered.current || saving.current) return;
    answered.current = true;
    const option = current!.options[choice]!;
    setPicked(choice);
    setResults([...results, option.correct]);
    if (!option.correct) setWrong([...wrong, describeWrong(current!, option)]);
    if (autoRead(kid)) speak(option.correct ? '答对了' : `正确答案是 ${current!.options.find((o) => o.correct)!.value}`);
  };

  const next = () => {
    if (index + 1 >= total) return void save(false);
    answered.current = false;
    setIndex(index + 1);
    setPicked(null);
    if (autoRead(kid)) speak(set.questions[index + 1]!.prompt);
  };

  const again = () => {
    answered.current = false;
    setSet(newQuiz(kid, family, node));
    setIndex(0);
    setPicked(null);
    setResults([]);
    setWrong([]);
    setPhase({ type: 'asking' });
  };

  const openRoot = (root: string) => {
    close();
    dispatch({ type: 'openNode', node: root });
  };

  const chosen = picked === null ? undefined : current?.options[picked];
  return (
    <Sheet title={`做题 · ${node.title}`} closeOnBackdrop={false} onClose={requestClose}>
      {bad ? (
        <Notice tone="bad" title="这个知识点的题目有问题，请告诉家长">
          {set.problems.join('；')}
        </Notice>
      ) : phase.type === 'result' ? (
        <Result
          kid={kid}
          rule={family.rules.pass}
          graph={graph}
          node={node}
          total={total}
          right={total - wrong.length}
          passed={phase.outcome.passed}
          onAgain={again}
          onOpen={openRoot}
          onClose={close}
        />
      ) : phase.type === 'failed' && phase.closing ? (
        <div class="quiz-end">
          <SaveFailed />
          <div class="quiz-buttons">
            <Button onClick={() => void save(true)}>再试一次</Button>
            <Button variant="soft" onClick={close}>
              不存了，关掉
            </Button>
          </div>
        </div>
      ) : (
        <div class="quiz">
          <Dots total={total} results={results} current={index} />
          <p class="question" tabIndex={-1} ref={question}>
            <RichText text={current!.prompt} />
          </p>
          {young && speechSupported() && (
            <Button variant="soft" onClick={() => speak(current!.prompt)}>
              再听一遍
            </Button>
          )}
          {current!.visual && <Figure spec={current!.visual} />}
          <Choices key={index} options={current!.options} picked={picked} onPick={pick} />
          <div aria-live="polite">
            {chosen &&
              (chosen.correct ? (
                <Notice tone="good" title="答对了！" />
              ) : (
                <Notice tone="bad">
                  <b>
                    正确答案是 <RichText text={current!.options.find((o) => o.correct)!.value} />
                  </b>
                  {chosen.hint && <RichText text={chosen.hint} />}
                </Notice>
              ))}
          </div>
          {phase.type === 'failed' && <SaveFailed />}
          {picked !== null && (
            <div class="quiz-buttons" ref={after}>
              <Button wide disabled={phase.type === 'saving'} onClick={next}>
                {phase.type === 'failed' ? '再试一次' : index + 1 < total ? '下一题' : '看结果'}
              </Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
