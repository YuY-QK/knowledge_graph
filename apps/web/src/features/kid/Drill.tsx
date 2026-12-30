import type { GraphNode, Option, Question } from '@kg/core';
import { judgeEnglish, sentenceAsks, sentenceQuestion, wordQuestion } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Listen, Notice, Sheet, SpellIn, WordOrder } from '../../ui/index.ts';
import { canHearEnglish, sayEnglish, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import './english.css';

/** 要练的一样：单词、句子，或者短文里的一句 */
interface Item {
  en: string;
  zh: string;
  ipa?: string;
  example?: { en: string; zh: string };
  /** 盖住以后自己写的那一问；只要会认的没有 */
  recall?: () => Question;
  /** 盖住以后是拼还是排 */
  way?: '拼' | '排';
}

/** “做”是练字词句的：英语听读拼，语文写字、背诗；没有就是 null */
export function drillOf(node: GraphNode): { name: string; about: string; title: string; text: string } | null {
  if (node.recite) return { name: '开始背', about: '背一背', title: '读熟，再一句一句背', text: '先听、跟着读，再盖住一句一句背。不算对错，想试几次都行。' };
  if (node.chars?.length) return { name: '开始写', about: '写一写', title: '描一描，看着写，盖住写', text: '每个字写三遍：先描着写，再看着写，最后盖住写。不算对错，想试几次都行。' };
  return canDrill(node) ? { name: '开始听读拼', about: '听读拼', title: '听一听，读一读，自己拼', text: '一个一个来：先听，跟着读，再盖住自己写。不算对错，想试几次都行。' } : null;
}

/** 有没有能听读拼的 */
const canDrill = ({ words, sentences, passage }: GraphNode): boolean => Boolean(words?.length || sentences?.length || passage?.length);

function itemsOf({ words = [], sentences = [], passage = [] }: GraphNode): Item[] {
  return [
    ...words.map((word, at): Item => ({ ...word, ...(word.spell && { way: '拼' as const, recall: () => wordQuestion(words, at, 'spell', Math.random, true) }) })),
    ...sentences.map((one, at): Item => ({ ...one, ...(sentenceAsks(sentences, at, false).includes('order') && { way: '排' as const, recall: () => sentenceQuestion(sentences, at, 'order', Math.random) }) })),
    ...passage,
  ];
}

/** 做：一个个听、跟着读，再盖住自己拼、自己排。不计分，想试几次都行 */
export function Drill({ node, onClose, onQuiz }: { node: GraphNode; onClose: () => void; onQuiz?: () => void }) {
  const [items] = useState(() => itemsOf(node));
  const [at, setAt] = useState(0);
  /** 盖住以后正在答的；null 是正在看 */
  const [asking, setAsking] = useState<{ question: Question; turn: number } | null>(null);
  const [chosen, setChosen] = useState<Option | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const item = items[at];

  useEffect(() => stopSpeaking, []);
  // 换了内容，焦点跟过来，读屏能听到
  useEffect(() => heading.current?.focus(), [at, asking?.turn]);
  // 第一个在打开以后就读。已经点过“开始”，iPad 允许
  useEffect(() => void (item && sayEnglish(item.en)), []);

  const go = (to: number) => {
    setAt(to);
    setAsking(null);
    setChosen(null);
    const next = items[to];
    if (next) sayEnglish(next.en);
  };
  const cover = () => {
    stopSpeaking();
    setChosen(null);
    setAsking({ question: item!.recall!(), turn: (asking?.turn ?? 0) + 1 });
  };
  const answer = (value: string) => {
    setChosen(judgeEnglish(asking!.question, value));
    sayEnglish(item!.en);
  };

  if (!item) {
    return (
      <Sheet title="听读拼" onClose={onClose}>
        <div class="drill">
          <div class="big">
            <h3 tabIndex={-1} ref={heading}>
              {items.length} 个都过了一遍！
            </h3>
            <p class="muted">还不熟的，可以再来一遍。</p>
          </div>
          <div class="drill-foot">
            {onQuiz && (
              <Button variant="star" wide onClick={onQuiz}>
                去做题
              </Button>
            )}
            <Button variant="soft" wide onClick={() => go(0)}>
              再来一遍
            </Button>
          </div>
        </div>
      </Sheet>
    );
  }

  const spelling = asking?.question.letters !== undefined;
  const next = (variant: 'star' | 'soft') => (
    <Button variant={variant} wide onClick={() => go(at + 1)}>
      {at === items.length - 1 ? '练完了' : '下一个'}
    </Button>
  );
  return (
    <Sheet title="听读拼" closeOnBackdrop={false} onClose={onClose}>
      <div class="drill">
        <p class="count">
          第 {at + 1} 个，共 {items.length} 个
        </p>
        {asking ? (
          <>
            <h3 tabIndex={-1} ref={heading}>
              {item.zh}
            </h3>
            {speechSupported() && <Listen onPlay={(slow) => sayEnglish(item.en, slow)} />}
            {spelling ? (
              <SpellIn key={asking.turn} mask={asking.question.letters!} capital={/^[A-Z]/.test(item.en)} result={chosen && chosen.correct} onFill={answer} />
            ) : (
              <WordOrder key={asking.turn} tiles={asking.question.tiles!} end={/[.?!]*$/.exec(item.en)![0]} result={chosen && chosen.correct} onFill={answer} />
            )}
            {chosen && (
              <div aria-live="polite">
                <Notice tone={chosen.correct ? 'good' : 'normal'}>
                  {chosen.correct ? '对了！' : '再看一眼：'}
                  <b lang="en">{item.en}</b>
                </Notice>
              </div>
            )}
          </>
        ) : (
          <>
            <div class="big">
              <b lang="en" class={item.en.length > 14 ? 'long' : ''}>
                {item.en}
              </b>
              {item.ipa && <p class="muted">/{item.ipa}/</p>}
              <h3 tabIndex={-1} ref={heading}>
                {item.zh}
              </h3>
              {item.example && (
                <p>
                  <span lang="en">{item.example.en}</span>
                  <br />
                  <span class="muted">{item.example.zh}</span>
                </p>
              )}
            </div>
            {speechSupported() && <Listen onPlay={(slow) => sayEnglish(item.en, slow)} />}
            <p class="count" style="text-align: center">
              {canHearEnglish() ? '先听，再跟着大声读一遍。没有声音，就看看静音开关和音量。' : '这台设备没有英语的声音，先自己读一读。'}
            </p>
          </>
        )}
        <div class="drill-foot">
          {!asking && item.recall && (
            <Button variant="star" wide onClick={cover}>
              盖住它，自己{item.way}
            </Button>
          )}
          {!asking && next(item.recall ? 'soft' : 'star')}
          {asking && !chosen && (
            <Button variant="soft" wide onClick={() => setAsking(null)}>
              再看一眼
            </Button>
          )}
          {chosen && !chosen.correct && (
            <Button variant="star" wide onClick={cover}>
              再试一次
            </Button>
          )}
          {chosen && next(chosen.correct ? 'star' : 'soft')}
        </div>
      </div>
    </Sheet>
  );
}
