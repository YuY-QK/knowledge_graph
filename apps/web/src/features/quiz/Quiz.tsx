import { bookOrder, everLit, type Constellation, type Family, type Graph, type Kid, type MistakeCause, type Option, type Question } from '@kg/core';
import { isTyped } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Choices, Dots, Notice, RichText, Sheet, type SlotResult } from '../../ui/index.ts';
import { finishedConstellations } from '../../usecases/family/constellations.ts';
import { createSimilar, describeWrong, keepQuiz, partsOf, type AskedWrong } from '../../usecases/family/quiz.ts';
import { kidView } from '../../usecases/family/store.ts';
import { isEnglish, sayText, speak, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch, QuizSession, Step } from '../app/state.ts';
import { CausePick } from '../common/CausePick.tsx';
import { drawOption } from '../common/Drawing.tsx';
import { SaveFailed } from '../common/useSave.tsx';
import { useScratch } from '../common/useScratch.tsx';
import { Ask, Write } from './Ask.tsx';
import { Result } from './Result.tsx';
import { ReviewResult } from './ReviewResult.tsx';
import { autoRead, broken, newQuiz, newReview, readQuestion } from './start.ts';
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
  const shapes = () => finishedConstellations(kid, graph).map(({ id }) => id);
  const start = () => ({ keeper: keepQuiz(kid.id), before: shapes(), known: set.node !== null && everLit(kidView(kid), set.node) });
  /** 这一组存到哪了；开始前连成了哪些星座，单独练的这颗是不是学会过 */
  const [round, setRound] = useState(start);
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

  /**
   * 答一道存一道：这时候应用被关掉、页面刷新也不丢。还能补一道的知识点先只记错题，补完再算。
   * 没存成先不打断，点“看结果”或关闭时会再存一次，还不行才提示。
   */
  const keep = (results: readonly SlotResult[], wrong: readonly AskedWrong[], mending: boolean) => {
    const parts = partsOf(set.asks, results, wrong).map((part) => (mending && part.node === ask!.node ? { ...part, done: false } : part));
    round.keeper.keep(parts).catch(() => {});
  };

  /** 做完了或中途关掉：题都答过的知识点照算，其余只记做错的。存失败时答案都留着，可以再存 */
  const save = async (closing: boolean) => {
    if (saving.current) return;
    saving.current = true;
    setPhase({ type: 'saving' });
    try {
      await round.keeper.keep(parts);
      const passed = round.keeper.passed();
      if (passed.length > 0) dispatch({ type: 'justLit', node: passed[0]! });
      if (closing) return close();
      const formed = finishedConstellations(kid, graph).filter(({ id }) => !round.before.includes(id));
      setPhase({ type: 'result', passed, formed });
      if (autoRead(kid)) speak(praise(passed) + formed.map(({ shape }) => `，还连成了${shape.name}座`).join(''));
    } catch {
      setPhase({ type: 'failed', closing });
    } finally {
      saving.current = false;
    }
  };

  const praise = (passed: readonly string[]) => {
    if (alone) return passed.length > 0 ? `太棒了，${alone.title}${round.known ? '记得更牢了' : '亮起来了'}` : `答对了${right}道，再来一次吧`;
    return passed.length > 0 ? `太棒了，${passed.length}颗星记住了` : `答对了${right}道，明天再来复习吧`;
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
    const now = !retry ? [...results, option.correct ? 'right' as const : 'wrong' as const] : option.correct ? results.with(index, 'fixed') : results;
    const missed = !option.correct
      ? [...wrong, { id: crypto.randomUUID(), node: ask!.node, ...describeWrong(current!, option) }]
      // 刚才做错的那一次就是最后一条
      : retry ? wrong.with(-1, { ...wrong.at(-1)!, fixed: true }) : wrong;
    // 每题只补一次；补的还是做错，就下次再来
    const more = option.correct || retry ? null : (createSimilar(graph.byId.get(ask!.node)!, current!, [...set.asks.map(({ question }) => question), ...extra]) ?? null);
    setResults(now);
    setWrong(missed);
    setSimilar(more);
    keep(now, missed, more !== null);
    const { value } = current!.options.find((o) => o.correct)!;
    if (autoRead(kid)) speak(option.correct ? '答对了' : `正确答案是 ${value}`);
    // 英语的词句、背的诗文，答完再听一遍正确的
    else if (isEnglish(value) || current!.cloze !== undefined) sayText(value);
  };

  /** 标刚才做错的那一次 */
  const markCause = (cause: MistakeCause | null) => {
    const { cause: _, ...last } = wrong.at(-1)!;
    const marked = wrong.with(-1, { ...last, ...(cause && { cause }) });
    setWrong(marked);
    keep(results, marked, similar !== null);
  };

  const next = () => {
    if (similar) {
      answered.current = false;
      setExtra([...extra, similar]);
      setRetry(similar);
      setSimilar(null);
      setChosen(null);
      readQuestion(kid, similar, '再来一道同类的。');
      return;
    }
    if (index + 1 >= total) return void save(false);
    answered.current = false;
    setIndex(index + 1);
    setRetry(null);
    setChosen(null);
    readQuestion(kid, set.asks[index + 1]!.question);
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
    setRound(start());
  };

  const open = (node: string, book?: number, step?: Step) => {
    close();
    dispatch({ type: 'openNode', node, ...(book !== undefined && { book }), ...(step && { step }) });
  };

  const asking = !bad && phase.type !== 'result' && !(phase.type === 'failed' && phase.closing);
  const hint = chosen?.hint ?? current?.hint;
  return (
    <Sheet title={alone ? `做题 · ${alone.title}` : '今天的复习'} closeOnBackdrop={false} tools={asking && current!.write === undefined && scratch.button} onClose={requestClose}>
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
          known={round.known}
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
            <Ask question={current!} kid={kid} heading={question} />
            {isTyped(current!) ? (
              <Write key={turn} question={current!} kid={kid} result={chosen && chosen.correct} canSkip onAnswer={answer} />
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
          {current!.write === undefined && scratch.board}
        </div>
      )}
    </Sheet>
  );
}
