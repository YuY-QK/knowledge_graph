import type { Graph, Kid, Option, Placement, Question } from '@kg/core';
import { isTyped } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { BigStar, Button, Choices, Notice, Sheet } from '../../ui/index.ts';
import { nextQuestion, placementAnswer, stateOf, stopPlacement, storeAnswer } from '../../usecases/family/placement.ts';
import { familyState } from '../../usecases/family/store.ts';
import { speak, stopSpeaking } from '../../usecases/speech.ts';
import { drawOption } from '../common/Drawing.tsx';
import { SaveFailed } from '../common/useSave.tsx';
import { useScratch } from '../common/useScratch.tsx';
import { Ask, Write } from '../quiz/Ask.tsx';
import { autoRead, readQuestion } from '../quiz/start.ts';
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
      if (next) readQuestion(kid, next.question);
      else if (autoRead(kid)) speak('摸底做完啦');
    } catch {
      setFailed({ option });
    } finally {
      saving.current = false;
    }
  };

  if (!asking) return <Done kid={kid} graph={graph} placement={placement} onRoute={onRoute} onClose={onClose} />;
  const { turn } = asking;
  const { options } = asking.question;
  return (
    <Sheet title="摸底 · 看看你会多少" closeOnBackdrop={false} tools={scratch.button} onClose={onClose}>
      <div class="desk">
        <div class="quiz">
          <p class="turn">
            <b>第 {turn} 题</b>
            <span>最多 {placement.limit} 题，累了可以先停下，下次接着做</span>
          </p>
          <Ask question={asking.question} kid={kid} heading={question} />
          {isTyped(asking.question) ? (
            <Write key={turn} question={asking.question} kid={kid} result={null} onAnswer={(option) => void answer(option)} />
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
                {!isTyped(asking.question) && (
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
