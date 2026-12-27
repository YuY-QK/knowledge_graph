import type { Graph, Kid, Option, Placement, Question } from '@kg/core';
import { answerPieces, judgeFill } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { BigStar, Button, Choices, Figure, FillIn, Icon, Notice, RichText, Sheet } from '../../ui/index.ts';
import { nextQuestion, placementAnswer, stateOf, stopPlacement, storeAnswer } from '../../usecases/family/placement.ts';
import { familyState } from '../../usecases/family/store.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import { Drawing, drawOption } from '../common/Drawing.tsx';
import { SaveFailed } from '../common/useSave.tsx';
import { useScratch } from '../common/useScratch.tsx';
import { autoRead, showDot } from '../quiz/start.ts';
import '../quiz/quiz.css';
import './placement.css';

type Asking = { node: string; question: Question };

interface Props {
  kid: Kid;
  graph: Graph;
  placement: Placement;
  /** 打开弹层的那次点按里出好的题；没有题可考是 null */
  first: Asking | null;
  onRoute: boolean;
  onClose: () => void;
}

/** 孩子做摸底：不说对错，答一道存一道，随时能停 */
export function PlacementQuiz({ kid, graph, placement, first, onRoute, onClose }: Props) {
  /** 正在考哪一道。turn 是第几题；一起换，存的时候页面不会闪 */
  const [asking, setAsking] = useState(first && { ...first, turn: placement.answers.length + 1 });
  /** 从选项里选了哪个；按“下一题”之前能改 */
  const [picked, setPicked] = useState<number | null>(null);
  /** 没存成功的那个回答，可以再存一次 */
  const [failed, setFailed] = useState<{ option: Option | null } | null>(null);
  const saving = useRef(false);
  const question = useRef<HTMLParagraphElement>(null);
  const young = kid.grade <= 2;
  const scratch = useScratch(String(asking?.turn));

  useEffect(() => stopSpeaking, []);
  useEffect(() => question.current?.focus({ preventScroll: true }), [asking]);
  useEffect(() => {
    // 布置以后题被删光了：没有能考的，直接算做完，不留一个点了没反应的任务
    if (!first && placement.doneAt === null) void stopPlacement(placement.id).catch(() => {});
  }, []);

  /** option 是 null 表示说“不会” */
  const answer = async (option: Option | null) => {
    if (saving.current || !asking) return;
    saving.current = true;
    setFailed(null);
    try {
      await storeAnswer(placement.id, placementAnswer(graph.byId.get(asking.node)!, asking.question, option, placement.answers));
      const state = familyState();
      const now = state.status === 'ready' ? state.family.placements.find((one) => one.id === placement.id) : undefined;
      const next = now && now.doneAt === null ? nextQuestion(graph, now) : null;
      setPicked(null);
      setAsking(next && { ...next, turn: now!.answers.length + 1 });
      if (autoRead(kid)) speak(next ? next.question.prompt : '摸底做完啦');
    } catch {
      setFailed({ option });
    } finally {
      saving.current = false;
    }
  };

  /** 大小对、写法还差一点的，先让孩子改 */
  const fill = (typed: string[]): string | null => {
    const judged = judgeFill(asking!.question, typed);
    if ('option' in judged) {
      void answer(judged.option);
      return null;
    }
    if (autoRead(kid)) speak(judged.again);
    return judged.again;
  };

  if (!asking) return <Done kid={kid} graph={graph} placement={placement} onRoute={onRoute} onClose={onClose} />;
  const { turn } = asking;
  const { prompt, visual, figure, options, signed } = asking.question;
  return (
    <Sheet title="摸底 · 看看你会多少" closeOnBackdrop={false} tools={scratch.button} onClose={onClose}>
      <div class="desk">
        <div class="quiz">
          <p class="turn">
            <b>第 {turn} 题</b>
            <span>最多 {placement.limit} 题，累了可以先停下，下次接着做</span>
          </p>
          <p class="question" tabIndex={-1} ref={question}>
            <RichText text={prompt} />
          </p>
          {young && speechSupported() && (
            <Button variant="soft" onClick={() => speak(prompt)}>
              <Icon name="sound" />
              再听一遍
            </Button>
          )}
          {visual && <Figure spec={visual} />}
          {figure && <Drawing id={figure} />}
          {asking.question.fill ? (
            <FillIn key={turn} pieces={answerPieces(asking.question)} dot={showDot(kid, asking.question)} minus={signed === true} result={null} onFill={fill} />
          ) : (
            <Choices key={turn} draw={drawOption} options={options} picked={picked} quiet onPick={setPicked} />
          )}
          {failed && <SaveFailed />}
          <div class="quiz-buttons">
            {failed ? (
              <Button wide onClick={() => void answer(failed.option)}>
                再试一次
              </Button>
            ) : (
              <>
                {!asking.question.fill && (
                  <Button wide disabled={picked === null} onClick={() => void answer(options[picked!]!)}>
                    下一题
                  </Button>
                )}
                <Button variant="soft" onClick={() => void answer(null)}>
                  这个我不会
                </Button>
              </>
            )}
          </div>
        </div>
        {scratch.board}
      </div>
    </Sheet>
  );
}

function Done({ kid, graph, placement, onRoute, onClose }: Pick<Props, 'kid' | 'graph' | 'placement' | 'onRoute' | 'onClose'>) {
  const { known } = stateOf(graph, placement);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current!.focus(), []);
  const count = placement.answers.length;
  return (
    <Sheet title="摸底 · 看看你会多少" onClose={onClose}>
      <div class="quiz-end">
        {count > 0 && <BigStar />}
        <h3 tabIndex={-1} ref={heading}>
          {count > 0 ? '摸底做完啦！' : '现在没有能考的题'}
        </h3>
        {count === 0 ? (
          <Notice>请家长在“内容”里加几道题，再来摸底。</Notice>
        ) : (
          <>
            <p>
              {kid.name}答了 {count} 道题{known.size > 0 ? `，算下来已经会了 ${known.size} 个知识点！` : '，真棒！'}
            </p>
            <p class="book-line">等家长看过结果，{known.size > 0 ? '会的星星就会亮起来。' : '就知道从哪里开始学了。'}</p>
          </>
        )}
        <div class="quiz-buttons">
          <Button variant="star" wide onClick={onClose}>
            {onRoute ? '接着走今天的路线' : '回星图看看'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
