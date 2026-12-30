import type { Kid, Option, Question } from '@kg/core';
import { answerPieces, judgeCloze, judgeEnglish, judgeFill, judgeWritten } from '@kg/templates';
import type { Ref } from 'preact';
import { Button, ClozeIn, Figure, FillIn, HandWrite, Icon, Listen, RichText, SpellIn, WordOrder } from '../../ui/index.ts';
import { sayText, speak, speechSupported } from '../../usecases/speech.ts';
import { Drawing } from '../common/Drawing.tsx';
import { Hanzi } from '../common/Hanzi.tsx';
import { autoRead, showDot } from './start.ts';

/** 题目：短文、题干、听的按钮和图。做题和摸底都用 */
export function Ask({ question, kid, heading }: { question: Question; kid: Kid; heading: Ref<HTMLParagraphElement> }) {
  const { prompt, passage, say, visual, figure } = question;
  return (
    <>
      {passage && <p class="passage">{passage}</p>}
      <p class="question" tabIndex={-1} ref={heading}>
        <RichText text={prompt} />
      </p>
      {speechSupported() && say !== undefined && <Listen onPlay={(slow) => sayText(say, slow)} tip="没有声音？看看静音开关和音量。" />}
      {kid.grade <= 2 && speechSupported() && say === undefined && (
        <Button variant="soft" onClick={() => speak(prompt)}>
          <Icon name="sound" />
          再听一遍
        </Button>
      )}
      {visual && <Figure spec={visual} />}
      {figure && <Drawing id={figure} />}
    </>
  );
}

/** 自己写答案：填数、拼单词、连词成句、手写字、点字块填空。canSkip：手写时能说“不会写”。result 是答完的对错 */
export function Write({ question, kid, result, canSkip = false, onAnswer }: { question: Question; kid: Kid; result: boolean | null; canSkip?: boolean; onAnswer: (option: Option) => void }) {
  const { letters, tiles, cloze, write } = question;
  const english = (value: string) => onAnswer(judgeEnglish(question, value));
  const right = question.options.find(({ correct }) => correct)?.value ?? '';
  if (write !== undefined) {
    return (
      <>
        <Hanzi char={write}>{(data) => <HandWrite data={data} result={result} onDone={(clean) => onAnswer(judgeWritten(question, clean ? 'right' : 'helped'))} />}</Hanzi>
        {canSkip && result === null && (
          <div class="skip">
            <Button variant="soft" onClick={() => onAnswer(judgeWritten(question, 'forgot'))}>
              不会写，看笔顺
            </Button>
          </div>
        )}
      </>
    );
  }
  if (cloze !== undefined && tiles) return <ClozeIn cloze={cloze} tiles={tiles} result={result} onFill={(placed) => onAnswer(judgeCloze(question, placed))} />;
  if (letters !== undefined) return <SpellIn mask={letters} capital={/^[A-Z]/.test(right)} result={result} onFill={english} />;
  if (tiles) return <WordOrder tiles={tiles} end={/[.?!]*$/.exec(right)![0]} result={result} onFill={english} />;
  /** 大小对、写法还差一点的先不算答，说一句让孩子改 */
  const fill = (typed: string[]): string | null => {
    const judged = judgeFill(question, typed);
    if ('option' in judged) {
      onAnswer(judged.option);
      return null;
    }
    if (autoRead(kid)) speak(judged.again);
    return judged.again;
  };
  return <FillIn pieces={answerPieces(question)} dot={showDot(kid, question)} minus={question.signed === true} result={result} onFill={fill} />;
}
