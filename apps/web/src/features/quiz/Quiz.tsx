import { bookOrder, type Constellation, type Family, type Graph, type Kid, type MistakeCause, type Option, type Question } from '@kg/core';
import { answerPieces, judgeFill } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Choices, Dots, Figure, FillIn, Icon, Notice, RichText, Sheet, type SlotResult } from '../../ui/index.ts';
import { finishedConstellations } from '../../usecases/family/constellations.ts';
import { createSimilar, describeWrong, partsOf, submitQuiz, type AskedWrong } from '../../usecases/family/quiz.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch, QuizSession, Step } from '../app/state.ts';
import { CausePick } from '../common/CausePick.tsx';
import { Drawing, drawOption } from '../common/Drawing.tsx';
import { SaveFailed } from '../common/useSave.tsx';
import { useScratch } from '../common/useScratch.tsx';
import { Result } from './Result.tsx';
import { ReviewResult } from './ReviewResult.tsx';
import { autoRead, broken, newQuiz, newReview, showDot } from './start.ts';
import './quiz.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  set: QuizSession;
  /** 是今天路线里的一步 */
  onRoute: boolean;
  dispatch: Dispatch;
}

type Phase =
  | { type: 'asking' }
  | { type: 'saving' }
  /** closing：是点关闭时存的 */
  | { type: 'failed'; closing: boolean }
  /** passed 是通过了的知识点，formed 是这次连成的星座 */
  | { type: 'result'; passed: string[]; formed: Constellation[] };

/** 做题：一个知识点练一组，或者几个知识点混着复习 */
export function Quiz({ kid, family, graph, set: first, onRoute, dispatch }: Props) {
  const [set, setSet] = useState(first);
  /** 第几题；做错后补的那道还算原来那一题 */
  const [index, setIndex] = useState(0);
  /** 正在做的补题 */
  const [retry, setRetry] = useState<Question | null>(null);
  /** 做错后要补的题，点“再来一道”才换上 */
  const [similar, setSimilar] = useState<Question | null>(null);
  /** 这次出过的补题 */
  const [extra, setExtra] = useState<Question[]>([]);
  /** 选了或填了什么；没答是 null */
  const [chosen, setChosen] = useState<Option | null>(null);
  const [results, setResults] = useState<SlotResult[]>([]);
  const [wrong, setWrong] = useState<AskedWrong[]>([]);
  const [phase, setPhase] = useState<Phase>({ type: 'asking' });
  const answered = useRef(false);
  const saving = useRef(false);
  const question = useRef<HTMLParagraphElement>(null);
  const after = useRef<HTMLDivElement>(null);

  /** 只练一个知识点时是它；混合复习时没有 */
  const alone = set.node === null ? undefined : graph.byId.get(set.node)!;
  const total = set.asks.length;
  const ask = set.asks[index];
  const current = retry ?? ask?.question;
  const turn = `${index}/${retry ? 'retry' : ''}`;
  const scratch = useScratch(turn);
  const right = results.filter((result) => result !== 'wrong').length;
  const young = kid.grade <= 2;
  const bad = broken(set);
  const parts = bad ? [] : partsOf(set.asks, results, wrong);
  const close = () => dispatch({ type: 'closeOverlay' });
  /** 看完结果 */
  const leave = () => (onRoute ? dispatch({ type: 'goRoute' }) : close());

  useEffect(() => stopSpeaking, []);
  useEffect(() => question.current?.focus({ preventScroll: true }), [set, index, retry]);
  useEffect(() => {
    if (chosen) after.current?.querySelector('button')?.focus();
  }, [chosen]);

  /** 做完了存整次；中途关掉，题都答过的知识点照算，其余只记做错的。存失败时答案都留着，可以再存 */
  const save = async (closing: boolean) => {
    if (saving.current) return;
    saving.current = true;
    setPhase({ type: 'saving' });
    try {
      const before = new Set(finishedConstellations(kid, graph).map(({ id }) => id));
      const passed = await submitQuiz(kid.id, parts);
      if (passed.length > 0) dispatch({ type: 'justLit', node: passed[0]! });
      if (closing) return close();
      const formed = finishedConstellations(kid, graph).filter(({ id }) => !before.has(id));
      setPhase({ type: 'result', passed, formed });
      if (autoRead(kid)) speak(praise(passed) + formed.map(({ shape }) => `，还连成了${shape.name}座`).join(''));
    } catch {
      setPhase({ type: 'failed', closing });
    } finally {
      saving.current = false;
    }
  };

  const praise = (passed: readonly string[]) => {
    if (alone) return passed.length > 0 ? `太棒了，${alone.title}亮起来了` : `答对了${right}道，再来一次吧`;
    return passed.length > 0 ? `太棒了，${passed.length}颗星亮起来了` : `答对了${right}道，明天再来复习吧`;
  };

  const requestClose = () => {
    if (saving.current) return;
    if (phase.type === 'result') return leave();
    if (!parts.some((part) => part.done || part.wrong.length > 0)) return close();
    void save(true);
  };

  const answer = (option: Option) => {
    if (answered.current || saving.current) return;
    answered.current = true;
    setChosen(option);
    if (retry) {
      if (option.correct) {
        setResults(results.with(index, 'fixed'));
        // 刚才做错的那一次就是最后一条
        setWrong(wrong.with(-1, { ...wrong.at(-1)!, fixed: true }));
      }
    } else setResults([...results, option.correct ? 'right' : 'wrong']);
    if (!option.correct) {
      setWrong([...wrong, { node: ask!.node, ...describeWrong(current!, option) }]);
      // 每题只补一次；补的还是做错，就下次再来
      if (!retry) setSimilar(createSimilar(graph.byId.get(ask!.node)!, current!, [...set.asks.map(({ question }) => question), ...extra]) ?? null);
    }
    if (autoRead(kid)) speak(option.correct ? '答对了' : `正确答案是 ${current!.options.find((o) => o.correct)!.value}`);
  };

  /** 自己填的：大小对、写法还差一点的先不算答，说一句让孩子改 */
  const fill = (typed: string[]): string | null => {
    const judged = judgeFill(current!, typed);
    if ('option' in judged) {
      answer(judged.option);
      return null;
    }
    if (autoRead(kid)) speak(judged.again);
    return judged.again;
  };

  /** 标刚才做错的那一次 */
  const markCause = (cause: MistakeCause | null) => {
    const { cause: _, ...last } = wrong.at(-1)!;
    setWrong(wrong.with(-1, { ...last, ...(cause && { cause }) }));
  };

  const next = () => {
    if (similar) {
      answered.current = false;
      setExtra([...extra, similar]);
      setRetry(similar);
      setSimilar(null);
      setChosen(null);
      if (autoRead(kid)) speak(`再来一道同类的。${similar.prompt}`);
      return;
    }
    if (index + 1 >= total) return void save(false);
    answered.current = false;
    setIndex(index + 1);
    setRetry(null);
    setChosen(null);
    if (autoRead(kid)) speak(set.asks[index + 1]!.question.prompt);
  };

  const again = () => {
    answered.current = false;
    setSet(alone ? newQuiz(kid, family, alone) : newReview(kid, family, graph));
    setIndex(0);
    setRetry(null);
    setSimilar(null);
    setExtra([]);
    setChosen(null);
    setResults([]);
    setWrong([]);
    setPhase({ type: 'asking' });
  };

  const open = (node: string, book?: number, step?: Step) => {
    close();
    dispatch({ type: 'openNode', node, ...(book !== undefined && { book }), ...(step && { step }) });
  };

  const asking = !bad && phase.type !== 'result' && !(phase.type === 'failed' && phase.closing);
  const hint = chosen?.hint ?? current?.hint;
  return (
    <Sheet title={alone ? `做题 · ${alone.title}` : '今天的复习'} closeOnBackdrop={false} tools={asking && scratch.button} onClose={requestClose}>
      {bad ? (
        <Notice tone="bad" title="这个知识点的题目有问题，请告诉家长">
          {set.problems.join('；')}
        </Notice>
      ) : phase.type === 'result' && !alone ? (
        <ReviewResult
          kid={kid}
          family={family}
          graph={graph}
          parts={parts}
          passed={phase.passed}
          formed={phase.formed}
          onRoute={onRoute}
          onAgain={again}
          onOpen={(id, learn) => open(id, bookOrder(graph.byId.get(id)!.book), learn ? 'learn' : undefined)}
          onClose={leave}
        />
      ) : phase.type === 'result' && alone ? (
        <Result
          kid={kid}
          rule={family.rules.pass}
          graph={graph}
          node={alone}
          total={total}
          right={right}
          mistakes={wrong.length}
          passed={phase.passed.length > 0}
          formed={phase.formed}
          onRoute={onRoute}
          onAgain={again}
          onOpen={open}
          onBook={(book) => {
            close();
            dispatch({ type: 'pickBook', book });
          }}
          onClose={leave}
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
        <div class="desk">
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
            {current!.figure && <Drawing id={current!.figure} />}
            {current!.fill ? (
              <FillIn key={turn} pieces={answerPieces(current!)} dot={showDot(kid, current!)} minus={current!.signed === true} result={chosen && chosen.correct} onFill={fill} />
            ) : (
              <Choices key={turn} draw={drawOption} options={current!.options} picked={chosen && current!.options.indexOf(chosen)} onPick={(choice) => answer(current!.options[choice]!)} />
            )}
            <div aria-live="polite">
              {chosen &&
                (chosen.correct ? (
                  <Notice tone="good" title={retry ? '补对了！' : '答对了！'} />
                ) : (
                  <Notice tone="bad">
                    <b>
                      正确答案是 <RichText text={current!.options.find((o) => o.correct)!.value} />
                    </b>
                    {hint && <RichText text={hint} />}
                  </Notice>
                ))}
            </div>
            {chosen && !alone && <p class="from">考的是「{graph.byId.get(ask!.node)!.title}」</p>}
            {chosen && !chosen.correct && (
              <div class="cause">
                <p>是怎么错的？（可以不选）</p>
                <CausePick label="是怎么错的" value={wrong.at(-1)?.cause ?? null} onChange={markCause} />
              </div>
            )}
            {phase.type === 'failed' && <SaveFailed />}
            {chosen && (
              <div class="quiz-buttons" ref={after}>
                <Button wide disabled={phase.type === 'saving'} onClick={next}>
                  {phase.type === 'failed' ? '再试一次' : similar ? '再来一道同类的' : index + 1 < total ? '下一题' : '看结果'}
                </Button>
              </div>
            )}
          </div>
          {scratch.board}
        </div>
      )}
    </Sheet>
  );
}
