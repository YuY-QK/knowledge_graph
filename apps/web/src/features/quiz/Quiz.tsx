import type { Family, Graph, Kid, Question, QuizOutcome, WrongAnswer } from '@kg/core';
import type { QuizSet } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Choices, Dots, Figure, Icon, Notice, RichText, Sheet, type SlotResult } from '../../ui/index.ts';
import { createSimilar, describeWrong, leaveQuiz, submitQuiz } from '../../usecases/family/quiz.ts';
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
  /** 第几题；做错后补的那道还算原来那一题 */
  const [index, setIndex] = useState(0);
  /** 正在做的补题 */
  const [retry, setRetry] = useState<Question | null>(null);
  /** 做错后要补的题，点“再来一道”才换上 */
  const [similar, setSimilar] = useState<Question | null>(null);
  /** 这次出过的补题 */
  const [extra, setExtra] = useState<Question[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<SlotResult[]>([]);
  const [wrong, setWrong] = useState<WrongAnswer[]>([]);
  const [phase, setPhase] = useState<Phase>({ type: 'asking' });
  const answered = useRef(false);
  const saving = useRef(false);
  const question = useRef<HTMLParagraphElement>(null);
  const after = useRef<HTMLDivElement>(null);

  const total = set.questions.length;
  const current = retry ?? set.questions[index];
  const right = results.filter((result) => result !== 'wrong').length;
  const young = kid.grade <= 2;
  const bad = broken(set);
  const done = !bad && results.length === total;
  const close = () => dispatch({ type: 'closeOverlay' });

  useEffect(() => stopSpeaking, []);
  useEffect(() => question.current?.focus({ preventScroll: true }), [set, index, retry]);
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
        const outcome = await submitQuiz({ ...quiz, total, right });
        if (outcome.passed) dispatch({ type: 'justLit', node: id });
        if (closing) return close();
        setPhase({ type: 'result', outcome });
        if (autoRead(kid)) speak(outcome.passed ? `太棒了，${node.title}亮起来了` : `答对了${right}道，再来一次吧`);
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
    if (retry) {
      if (option.correct) {
        setResults(results.with(index, 'fixed'));
        // 刚才做错的那一次就是最后一条
        setWrong(wrong.with(-1, { ...wrong.at(-1)!, fixed: true }));
      }
    } else setResults([...results, option.correct ? 'right' : 'wrong']);
    if (!option.correct) {
      setWrong([...wrong, describeWrong(current!, option)]);
      // 每题只补一次；补的还是做错，就下次再来
      if (!retry) setSimilar(createSimilar(node, current!, [...set.questions, ...extra]) ?? null);
    }
    if (autoRead(kid)) speak(option.correct ? '答对了' : `正确答案是 ${current!.options.find((o) => o.correct)!.value}`);
  };

  const next = () => {
    if (similar) {
      answered.current = false;
      setExtra([...extra, similar]);
      setRetry(similar);
      setSimilar(null);
      setPicked(null);
      if (autoRead(kid)) speak(`再来一道同类的。${similar.prompt}`);
      return;
    }
    if (index + 1 >= total) return void save(false);
    answered.current = false;
    setIndex(index + 1);
    setRetry(null);
    setPicked(null);
    if (autoRead(kid)) speak(set.questions[index + 1]!.prompt);
  };

  const again = () => {
    answered.current = false;
    setSet(newQuiz(kid, family, node));
    setIndex(0);
    setRetry(null);
    setSimilar(null);
    setExtra([]);
    setPicked(null);
    setResults([]);
    setWrong([]);
    setPhase({ type: 'asking' });
  };

  const open = (node: string, book?: number) => {
    close();
    dispatch({ type: 'openNode', node, ...(book !== undefined && { book }) });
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
          right={right}
          mistakes={wrong.length}
          passed={phase.outcome.passed}
          onAgain={again}
          onOpen={open}
          onBook={(book) => {
            close();
            dispatch({ type: 'pickBook', book });
          }}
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
          {retry && <p class="retry">再来一道同类的，做对就补回来了</p>}
          <p class="question" tabIndex={-1} ref={question}>
            <RichText text={current!.prompt} />
          </p>
          {young && speechSupported() && (
            <Button variant="soft" onClick={() => speak(current!.prompt)}>
              <Icon name="sound" />
              再听一遍
            </Button>
          )}
          {current!.visual && <Figure spec={current!.visual} />}
          <Choices key={`${index}/${retry ? 'retry' : ''}`} options={current!.options} picked={picked} onPick={pick} />
          <div aria-live="polite">
            {chosen &&
              (chosen.correct ? (
                <Notice tone="good" title={retry ? '补对了！' : '答对了！'} />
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
                {phase.type === 'failed' ? '再试一次' : similar ? '再来一道同类的' : index + 1 < total ? '下一题' : '看结果'}
              </Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
