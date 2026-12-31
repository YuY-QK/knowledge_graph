import type { GraphNode, Hanzi as Char, Recite } from '@kg/core';
import { coverLine, fillCloze, partAt } from '@kg/templates';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, ClozeIn, HandWrite, Listen, Notice, Sheet, StrokeOrder } from '../../ui/index.ts';
import { sayLines, sayText, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import { Hanzi } from '../common/Hanzi.tsx';
import './english.css';
import './chinese.css';

interface Props {
  node: GraphNode;
  onClose: () => void;
  onQuiz?: () => void;
}

/** 做：字是描着写、看着写、盖住写；诗文是先读，再一句一句盖住背。不计分，想试几次都行 */
export function ChineseDrill({ node, ...rest }: Props) {
  if (node.recite) return <Reciting recite={node.recite} {...rest} />;
  return <Writing chars={node.chars ?? []} {...rest} />;
}

function Finished({ title, text, onAgain, onClose, onQuiz }: { title: string; text: string; onAgain: () => void } & Omit<Props, 'node'>) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <Sheet title={title} onClose={onClose}>
      <div class="drill">
        <div class="big">
          <h3 tabIndex={-1} ref={heading}>
            {text}
          </h3>
          <p class="muted">还不熟的，可以再来一遍。</p>
        </div>
        <div class="drill-foot">
          {onQuiz && (
            <Button variant="star" wide onClick={onQuiz}>
              去做题
            </Button>
          )}
          <Button variant="soft" wide onClick={onAgain}>
            再来一遍
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

const STAGES = ['描着写', '看着写', '盖住写'] as const;

function Writing({ chars, onClose, onQuiz }: { chars: readonly Char[] } & Omit<Props, 'node'>) {
  const [at, setAt] = useState(0);
  /** STAGES 里的第几步 */
  const [stage, setStage] = useState(0);
  const [turn, setTurn] = useState(0);
  const [clean, setClean] = useState<boolean | null>(null);
  const [showing, setShowing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const one = chars[at];

  useEffect(() => stopSpeaking, []);
  useEffect(() => heading.current?.focus(), [at, stage]);
  // 已经点过“开始”，iPad 允许读
  useEffect(() => void (one && sayText(one.word)), []);

  const go = (to: number, step: number) => {
    setAt(to);
    setStage(step);
    setTurn(turn + 1);
    setClean(null);
    setShowing(false);
    if (to !== at && chars[to]) sayText(chars[to].word);
  };

  if (!one) return <Finished title="写一写" text={'这一课的字都练完了！'} onAgain={() => go(0, 0)} onClose={onClose} {...(onQuiz && { onQuiz })} />;
  const last = stage === STAGES.length - 1;
  return (
    <Sheet title="写一写" closeOnBackdrop={false} onClose={onClose}>
      <div class="drill">
        <p class="count">
          第 {at + 1} 个，共 {chars.length} 个 · {STAGES[stage]}
        </p>
        <div class="char-head">
          {stage < 2 && <b>{one.char}</b>}
          <h3 tabIndex={-1} ref={heading}>
            {one.pinyin}　{stage < 2 ? one.word : one.word.replace(one.char, '＿')}
          </h3>
        </div>
        {speechSupported() && <Listen onPlay={(slow) => sayText(one.word, slow)} />}
        <Hanzi char={one.char}>
          {(data) => (showing ? <StrokeOrder key={one.char} data={data} /> : <HandWrite key={turn} data={data} trace={stage === 0} result={clean === null ? null : true} onDone={setClean} />)}
        </Hanzi>
        {clean !== null && (
          <div aria-live="polite">
            <Notice tone={clean ? 'good' : 'normal'}>{clean ? '写对了！' : (one.tip ?? '有的笔画要提示才写对，再写一次会更熟。')}</Notice>
          </div>
        )}
        <div class="drill-foot">
          {clean === null && (
            <Button variant="soft" wide onClick={() => (showing ? go(at, stage) : setShowing(true))}>
              {showing ? '看好了，接着写' : '看笔顺'}
            </Button>
          )}
          {clean === null && !showing && stage === 0 && (
            <Button variant="soft" wide onClick={() => go(at + 1, 0)}>
              会写了，跳过
            </Button>
          )}
          {clean !== null && (
            <Button variant={clean ? 'star' : 'soft'} wide onClick={() => (last ? go(at + 1, 0) : go(at, stage + 1))}>
              {!last ? `下一步：${STAGES[stage + 1]}` : at === chars.length - 1 ? '练完了' : '下一个'}
            </Button>
          )}
          {clean === false && (
            <Button variant="star" wide onClick={() => go(at, stage)}>
              再写一次
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/** 长的一段一段背：每段先读，再一句一句盖住 */
function Reciting({ recite, onClose, onQuiz }: { recite: Recite } & Omit<Props, 'node'>) {
  const { title, author, lines } = recite;
  /** 这一段从第几句开始 */
  const [first, setFirst] = useState(0);
  /** 正在背第几句；-1 是先读一遍 */
  const [at, setAt] = useState(-1);
  const [cover, setCover] = useState({ cloze: '', tiles: [] as string[], turn: 0 });
  const [right, setRight] = useState<boolean | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const starts = lines.flatMap(({ part }, i) => (i === 0 || part ? [i] : []));
  const { from, to } = partAt(recite, first);
  const nth = starts.indexOf(from) + 1;
  const more = nth < starts.length;
  const whole = lines.slice(from, to).map(({ text }) => text);

  useEffect(() => stopSpeaking, []);
  useEffect(() => heading.current?.focus(), [at, first]);
  useEffect(() => sayLines(whole), [first]);

  const go = (next: number) => {
    stopSpeaking();
    setAt(next);
    setRight(null);
    if (next >= 0 && next < to) setCover({ ...coverLine(recite, next, Math.random), turn: cover.turn + 1 });
  };
  const open = (start: number) => {
    go(-1);
    setFirst(start);
  };
  const answer = (placed: string[]) => {
    setRight(fillCloze(cover.cloze, placed) === lines[at]!.text);
    sayText(lines[at]!.text);
  };

  if (at === lines.length) return <Finished title="背一背" text={`《${title}》背完了！`} onAgain={() => open(0)} onClose={onClose} {...(onQuiz && { onQuiz })} />;
  const which = starts.length > 1 ? `第 ${nth} 段，共 ${starts.length} 段 · ` : '';
  return (
    <Sheet title="背一背" closeOnBackdrop={false} onClose={onClose}>
      <div class="drill">
        <p class="count">
          {which}
          {at < 0 ? '先读熟，再盖住背' : `第 ${at - from + 1} 句，共 ${to - from} 句`}
        </p>
        <div class="verse">
          <h3 tabIndex={-1} ref={heading}>
            {lines[from]!.part ?? title}
          </h3>
          {starts.length === 1 && <p class="muted">{author}</p>}
          {lines.slice(from, at < 0 ? to : at).map(({ text }) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        {at < 0 ? (
          <>
            {speechSupported() && <Listen onPlay={(slow) => sayLines(whole, slow)} />}
            <p class="count" style="text-align: center">
              先听，再跟着大声读两遍。
            </p>
          </>
        ) : (
          <>
            <ClozeIn key={cover.turn} cloze={cover.cloze} tiles={cover.tiles} result={right} onFill={answer} />
            {right !== null && (
              <div aria-live="polite">
                <Notice tone={right ? 'good' : 'normal'}>
                  {right ? '对了！' : '再看一眼：'}
                  <b>{lines[at]!.text}</b>
                </Notice>
              </div>
            )}
          </>
        )}
        <div class="drill-foot">
          {at < 0 && more && (
            <Button variant="soft" wide onClick={() => open(to)}>
              先背下一段
            </Button>
          )}
          {at < 0 && (
            <Button variant="star" wide onClick={() => go(from)}>
              盖住它，一句一句背
            </Button>
          )}
          {at >= 0 && right === null && (
            <Button variant="soft" wide onClick={() => go(-1)}>
              再看一眼
            </Button>
          )}
          {right === false && (
            <Button variant="star" wide onClick={() => go(at)}>
              再试一次
            </Button>
          )}
          {right !== null && (
            <Button variant={right ? 'star' : 'soft'} wide onClick={() => (at === to - 1 && more ? open(to) : go(at + 1))}>
              {at < to - 1 ? '下一句' : more ? '背下一段' : '背完了'}
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
