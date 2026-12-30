import { readExample, subjectName, subjectOf, type Kid, type MistakeCause, type MistakeQuestion, type Question, type Subject } from '@kg/core';
import { answerPieces, askedText, isTyped } from '@kg/templates';
import type { ComponentChildren, Ref } from 'preact';
import { Figure, RichText } from '../../ui/index.ts';
import { plain } from '../../usecases/family/quiz.ts';
import type { PrintGroup, PrintMistake } from '../../usecases/family/print.ts';
import { bookName, causeName, SOURCE_NAME } from '../common/describe.ts';
import { Drawing } from '../common/Drawing.tsx';
import './paper.css';

export interface PaperGroup extends PrintGroup {
  practice: Question[];
}

interface Props {
  kid: Kid;
  groups: readonly PaperGroup[];
  now: number;
  /** 要点和例题 */
  points: boolean;
  /** 最后的答案页 */
  answers: boolean;
  /** 每个知识点另起一页，好放进活页本 */
  separate: boolean;
  paper: Ref<HTMLDivElement>;
}

const causes = () => (['lost', 'slip', 'misread'] as const).map((cause): [MistakeCause, string] => [cause, causeName(cause)]);
/** 哪种错最多，就先说哪一句 */
const adviceFor = (cause: MistakeCause, subject: Subject): string => ({
  lost: '“不会”的最多：先看关键点和例题，看懂了再重做。',
  slip: subject === 'english' ? '“写错了”最多：写完把每个字母再对一遍。' : subject === 'chinese' ? '“写错了”最多：写完把每个字的笔画再看一遍。' : '“算错了”最多：做完换个方法算一遍，再对答案。',
  misread: `“看错题”最多：先圈出${subject === 'english' || subject === 'chinese' ? '' : '数字和'}问的是什么，再动笔。`,
})[cause];

const letter = (i: number) => String.fromCharCode(65 + i);
const day = (at: number) => {
  const date = new Date(at);
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
};
const short = (at: number) => `${new Date(at).getMonth() + 1}月${new Date(at).getDate()}日`;

/** 题目：文字、图、选项；自己填的画出空格 */
function Ask({ prompt, asked, blanks }: { prompt: string; asked: MistakeQuestion | null; blanks?: ComponentChildren }) {
  const options = asked?.options ?? [];
  const pictures = options.length > 0 && options.every(({ figure }) => figure !== undefined);
  const long = options.some(({ value }) => plain(value).length > 9);
  return (
    <>
      <p class="p-ask">
        <RichText text={prompt} />
      </p>
      {asked?.visual && <Figure spec={asked.visual} />}
      {asked?.figure && <Drawing id={asked.figure} />}
      {options.length > 0 && (
        <ol class={pictures ? 'p-picks p-pictures' : long ? 'p-picks p-long' : 'p-picks'}>
          {options.map(({ value, figure }, i) => (
            <li key={i}>
              <b>{letter(i)}.</b>
              {pictures ? <Drawing id={figure!} label={`选项 ${letter(i)}`} /> : <RichText text={value} />}
            </li>
          ))}
        </ol>
      )}
      {blanks}
    </>
  );
}

function Wrong({ one, index }: { one: PrintMistake; index: number }) {
  const { prompt, asked, lostFigure, mine, cause, source, at, times } = one;
  return (
    <li class="p-wrong">
      <span class="p-no">{index + 1}</span>
      <div>
        {prompt === '' ? <p class="p-ask p-faint">当时没写是哪道题，把原题抄在这里：</p> : <Ask prompt={prompt} asked={asked} />}
        {lostFigure && <p class="p-faint">（这道题有图，当时没有存下来）</p>}
        <p class="p-before">
          {mine.length > 0 && (
            <span>
              上次写的：
              {mine.map((value, i) => (
                <span key={i}>
                  {i > 0 && '；'}
                  <s>
                    <RichText text={value} />
                  </s>
                </span>
              ))}
            </span>
          )}
          <span class="p-faint">
            {SOURCE_NAME[source]} · {short(at)}
            {times > 1 && ` · 错过 ${times} 次`}
          </span>
        </p>
        <div class={mine.length > 0 ? 'p-redo' : 'p-redo p-tall'}>
          <span>重做</span>
        </div>
        <p class="p-why">
          <b>错因</b>
          {causes().map(([key, name]) => (
            <span key={key} class={key === cause ? 'p-box p-on' : 'p-box'}>
              <i aria-hidden="true">{key === cause ? '✓' : ''}</i>
              {name}
              {key === cause && <span class="sr">（选了）</span>}
            </span>
          ))}
          <span class="p-line">我错在</span>
        </p>
      </div>
    </li>
  );
}

/** 自己填的题：答案里的字照写，数的地方留空 */
function Blanks({ question }: { question: Question }) {
  return (
    <p class="p-blanks">
      答：
      {answerPieces(question).map((piece, i) =>
        'text' in piece ? (
          <RichText key={i} text={piece.text} />
        ) : piece.fraction ? (
          <span class="fr" key={i}>
            <span>
              <i class="p-gap" />
            </span>
            <span>
              <i class="p-gap" />
            </span>
          </span>
        ) : (
          <i class="p-gap" key={i} />
        ),
      )}
    </p>
  );
}

/** 一行只放得下一道：题目长，或者选项长、是图 */
const isWide = (question: Question) =>
  plain(question.prompt).length > 34 || question.passage !== undefined || question.tiles !== undefined || (!isTyped(question) && question.options.some(({ value, figure: drawn }) => drawn || plain(value).length > 9));

function Section({ title, tip, children, cls = '' }: { title: string; tip?: string; children: ComponentChildren; cls?: string }) {
  return (
    <section class={cls}>
      <h3>
        {title}
        {tip && <small>{tip}</small>}
      </h3>
      {children}
    </section>
  );
}

function Group({ group, index, points }: { group: PaperGroup; index: number; points: boolean }) {
  const { node, mistakes, practice, roots } = group;
  const { question, solution } = readExample(node.example);
  return (
    <article class="p-knot">
      <header>
        <b>{index + 1}</b>
        <h2>{node.title}</h2>
        <span>
          {bookName(node.book)}
          {node.book.unit && ` · ${node.book.unit}`}
        </span>
      </header>
      <Section title="错在哪里" tip="先盖住下面，自己重做一遍">
        <ol class="p-wrongs">
          {mistakes.map((one, i) => (
            <Wrong key={one.id} one={one} index={i} />
          ))}
        </ol>
      </Section>
      {points && (node.keyPoints.length > 0 || node.summary) && (
        <Section title="关键点" cls="p-points">
          {node.summary && (
            <p>
              <RichText text={node.summary} />
            </p>
          )}
          <ul>
            {node.keyPoints.map((point) => (
              <li key={point}>
                <RichText text={point} />
              </li>
            ))}
          </ul>
          {roots.length > 0 && <p class="p-roots">还是不会，就先回头补：{roots.join('、')}</p>}
        </Section>
      )}
      {points && question && (
        <Section title="例题" cls="p-sample">
          <p>
            <RichText text={question} />
          </p>
          {node.exampleFigure && <Drawing id={node.exampleFigure} />}
          {solution && (
            <p class="p-solution">
              <RichText text={solution} />
            </p>
          )}
        </Section>
      )}
      {practice.length > 0 && (
        <Section title="练习" tip="都做对，这里就补上了">
          <ol class="p-practice">
            {practice.map((one, i) => (
              <li key={i} class={isWide(one) ? 'p-wide' : ''}>
                <span class="p-no">{i + 1}</span>
                <div>
                  <Ask prompt={one.passage ? `${one.passage}\n${askedText(one)}` : isTyped(one) ? askedText(one) : one.prompt} asked={isTyped(one) ? { ...one, options: [] } : one} blanks={one.fill && <Blanks question={one} />} />
                  <div class="p-room" />
                </div>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </article>
  );
}

function Answers({ groups }: { groups: readonly PaperGroup[] }) {
  return (
    <article class="p-answers">
      <header>
        <h2>答案</h2>
        <span>这一页家长留着，做完再对</span>
      </header>
      {groups.map(({ node, mistakes, practice }, i) => (
        <section key={node.id}>
          <h3>
            {i + 1}. {node.title}
          </h3>
          <p class="p-label">原题</p>
          <ol>
            {mistakes.map(({ id, asked, answer }) => {
              const at = (asked?.options ?? []).findIndex(({ value }) => plain(value) === answer);
              return (
                <li key={id}>
                  {answer === null ? <span class="p-faint">家长记的题，没有存答案</span> : <RichText text={asked?.options && at >= 0 ? `${letter(at)}　${asked.options[at]!.value}` : answer} />}
                </li>
              );
            })}
          </ol>
          {practice.length > 0 && (
            <>
              <p class="p-label">练习</p>
              <ol>
                {practice.map((one, j) => {
                  const at = one.options.findIndex(({ correct }) => correct);
                  return (
                    <li key={j}>
                      <RichText text={`${isTyped(one) ? '' : `${letter(at)}　`}${one.options[at]!.value}`} />
                      {one.hint && (
                        <small>
                          <RichText text={one.hint} />
                        </small>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>
      ))}
    </article>
  );
}

/** 打印出来的错题本。预览、打印、存成文件都是它 */
export function Paper({ kid, groups, now, points, answers, separate, paper }: Props) {
  const all = groups.flatMap(({ mistakes }) => mistakes);
  const counts = causes().map(([key, name]) => ({ key, name, count: all.filter(({ cause }) => cause === key).length }));
  const none = all.filter(({ cause }) => cause === null).length;
  const most = [...counts].sort((a, b) => b.count - a.count)[0]!;
  const first = groups[0]?.node;
  const subject = first ? subjectOf(first) : 'math';
  return (
    <div class={`paper${separate ? ' p-separate' : ''}`} ref={paper}>
      <header class="p-cover">
        <h1>
          {kid.name}的错题本
          {first && <small>{subjectName(subjectOf(first))}</small>}
        </h1>
        <p class="p-sign">
          <span>整理日期：{day(now)}</span>
          <span class="p-line">订正日期</span>
          <span class="p-line">用时</span>
          <span class="p-line">家长签字</span>
        </p>
        <p class="p-sum">
          <b>
            {groups.length} 个知识点，{all.length} 道错题
          </b>
          {counts.filter(({ count }) => count > 0).map(({ key, name, count }) => (
            <span key={key}>
              {name} {count}
            </span>
          ))}
          {none > 0 && <span>没标错因 {none}</span>}
          {most.count > 0 && <em>{adviceFor(most.key, subject)}</em>}
        </p>
        <small>知识星图整理。{(subject === 'math' || subject === 'science') && '自带的知识点和题目来自 cn-math-taxonomy（作者 xiaoyang111222），CC BY-NC 4.0，有改动，不能用来赚钱。'}</small>
      </header>
      {groups.map((group, i) => (
        <Group key={group.node.id} group={group} index={i} points={points} />
      ))}
      {answers && <Answers groups={groups} />}
    </div>
  );
}
