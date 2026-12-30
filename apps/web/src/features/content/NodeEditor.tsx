import { ALL_BOOKS, bookOrder, lessonText, MAX_TITLE, placeProblem, readLesson, readSentences, readWords, sampleTelling, sentencesText, splitKeywords, subjectOf, titleProblem, wordsText, type Book, type Graph, type NodeInput } from '@kg/core';
import { plainFractions, tidyFractions } from '@kg/templates';
import { useState } from 'preact/hooks';
import { Button, ConfirmButton, Field, Icon, Notice, Sheet } from '../../ui/index.ts';
import { dropNode, restoreOriginal, setHidden, storeNode } from '../../usecases/content/edit.ts';
import { keywordsOf } from '../../usecases/content/terms.ts';
import { findLab } from '../../usecases/content/labs.ts';
import { viewingSubject } from '../../usecases/family/store.ts';
import { BookSelect } from '../common/BookSelect.tsx';
import { NodeSelect } from '../common/NodeSelect.tsx';
import { Restored, useDraft, useLeave } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';
import { LabSelect } from '../lab/LabSelect.tsx';
import { LabSheet } from '../lab/LabSheet.tsx';
import './content.css';

interface Draft {
  title: string;
  /** bookOrder */
  book: number;
  requires: string[];
  summary: string;
  example: string;
  keyPoints: string;
  lesson: string;
  keywords: string;
  telling: string;
  lab: string;
  words: string;
  sentences: string;
}

interface Props {
  graph: Graph;
  /** 没有就是新建 */
  id: string | undefined;
  /** 新建时先选好的那一册 */
  book: Book;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/** 新建或修改知识点 */
export function NodeEditor({ graph, id, book, onClose, onSaved }: Props) {
  // 删除后知识点就没有了，弹层关掉前还要用
  const [node] = useState(id === undefined ? undefined : graph.byId.get(id));
  const lessonNow = plainFractions(lessonText(node?.lesson));
  const subject = node ? subjectOf(node) : viewingSubject();
  const english = subject === 'english';
  const [wordsNow, sentencesNow] = [wordsText(node?.words), sentencesText(node?.sentences)];
  const draft = useDraft<Draft>(`node/${id ?? 'new'}`, () => ({
    title: node?.title ?? '',
    book: bookOrder(node?.book ?? book),
    requires: node?.declaredRequires ?? [],
    summary: plainFractions(node?.summary ?? ''),
    example: plainFractions(node?.example ?? ''),
    keyPoints: plainFractions(node?.keyPoints.join('\n') ?? ''),
    lesson: lessonNow,
    keywords: plainFractions(node?.keywords?.join('、') ?? ''),
    telling: plainFractions(node?.telling ?? ''),
    lab: findLab(node?.lab)?.id ?? '',
    words: wordsNow,
    sentences: sentencesNow,
  }));
  const [tried, setTried] = useState(false);
  const [looking, setLooking] = useState(false);
  const save = useSave();
  const leave = () => {
    draft.forget();
    onClose();
  };
  const leaving = useLeave(draft.dirty, leave);
  const { value } = draft;
  const change = (part: Partial<Draft>) => draft.set({ ...value, ...part });

  // 编到一半时更新了应用，早先的草稿里没有知识讲解、关键词和参考讲解
  const { lesson, problem: badLesson } = readLesson(tidyFractions(value.lesson ?? lessonNow));
  // 没动过的不传，免得算成改过
  const [writtenWords, writtenSentences] = [value.words ?? wordsNow, value.sentences ?? sentencesNow];
  const { words, problem: badWords } = readWords(writtenWords, node?.words);
  const { sentences, problem: badSentences } = readSentences(writtenSentences);
  const doc: NodeInput = {
    title: value.title,
    book: ALL_BOOKS.find((one) => bookOrder(one) === value.book) ?? book,
    requires: value.requires,
    summary: tidyFractions(value.summary),
    example: tidyFractions(value.example),
    keyPoints: value.keyPoints.split('\n').map((line) => tidyFractions(line.trim())).filter(Boolean),
    lesson,
    keywords: splitKeywords(tidyFractions(value.keywords ?? '')),
    telling: tidyFractions(value.telling ?? ''),
    quizzes: node?.quizzes ?? [],
    lab: value.lab,
    ...(writtenWords !== wordsNow && { words }),
    ...(writtenSentences !== sentencesNow && { sentences }),
  };
  /** 空着时会用的 */
  const auto = {
    keywords: keywordsOf({ title: doc.title, summary: doc.summary, example: doc.example, keyPoints: doc.keyPoints, lesson, subject: node ? subjectOf(node) : viewingSubject() }).join('、'),
    telling: sampleTelling({ title: doc.title, summary: doc.summary, example: doc.example, lesson }),
  };
  const badTitle = titleProblem(graph, doc.title, id);
  const badPlace = placeProblem(graph, id, doc);

  const submit = async (event: Event) => {
    event.preventDefault();
    setTried(true);
    if (badTitle || badPlace || badLesson || badWords || badSentences) return;
    let saved = '';
    if (await save.run(async () => (saved = await storeNode({ ...(id !== undefined && { id }), doc })))) {
      draft.forget();
      onSaved(saved);
    }
  };
  const run = async (work: () => Promise<unknown>) => (await save.run(work)) && leave();

  const area = (label: string, key: 'summary' | 'example' | 'keyPoints', rows: number) => (
    <Field label={label}>
      {(control) => <textarea {...control} rows={rows} value={value[key]} onInput={(event) => change({ [key]: event.currentTarget.value })} />}
    </Field>
  );
  const lab = findLab(value.lab);
  const titleOf = (one: string) => graph.byId.get(one)?.title ?? '（已经删掉的）';

  return (
    <>
      <Sheet title={node ? `编辑 · ${node.title}` : '新建知识点'} closeOnBackdrop={!draft.dirty} onClose={leaving.request}>
        <form class="edit" onSubmit={submit}>
          {draft.restored && <Restored />}
          <Field label={`名字（最多 ${MAX_TITLE} 个字）`} {...((tried || value.title) && badTitle && { error: badTitle })}>
            {(control) => <input {...control} type="text" autocomplete="off" value={value.title} onInput={(event) => change({ title: event.currentTarget.value })} />}
          </Field>
          <BookSelect value={value.book} onChange={(next) => change({ book: next })} />
          <div class="field">
            <span>要先会的知识点</span>
            {value.requires.length > 0 && (
              <div class="picked">
                {value.requires.map((one) => (
                  <button type="button" key={one} aria-label={`去掉：${titleOf(one)}`} onClick={() => change({ requires: value.requires.filter((other) => other !== one) })}>
                    {titleOf(one)}
                    <Icon name="close" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <NodeSelect
            label="再加一个要先会的"
            nodes={graph.nodes.filter((one) => one.id !== id && !value.requires.includes(one.id) && bookOrder(one.book) <= value.book)}
            value=""
            onChange={(one) => one && change({ requires: [...value.requires, one] })}
          />
          {badPlace && <Notice tone="bad">{badPlace}</Notice>}
          {english && (
            <>
              <Field label="单词（一行一个，先英文后中文；前面加 * 的要会拼）" {...(badWords && { error: badWords })}>
                {(control) => (
                  <textarea {...control} rows={6} autocapitalize="off" spellcheck={false} placeholder={'*clever /ˈklevə(r)/ 聪明的\nteam 队'} value={writtenWords} onInput={(event) => change({ words: event.currentTarget.value })} />
                )}
              </Field>
              <Field label="句子（一行一句，先英文后中文）" {...(badSentences && { error: badSentences })}>
                {(control) => (
                  <textarea {...control} rows={4} autocapitalize="off" spellcheck={false} placeholder={"What's he like? 他是什么样的人？"} value={writtenSentences} onInput={(event) => change({ sentences: event.currentTarget.value })} />
                )}
              </Field>
              <p class="muted">写好单词和句子，听、选、拼、连词成句的题会自动出，不用再一道道写。音标可以不写。</p>
            </>
          )}
          {area('一句话说明', 'summary', 2)}
          {area('例子', 'example', 3)}
          {area('要点（一行写一条）', 'keyPoints', 4)}
          <p class="muted">
            分数直接写 1/2，会显示成竖着的。例子写成“题目”换行“答案：……”，孩子就能先想一想，再点开看答案。
            {node?.exampleFigure && '改了例子，它原来的图就不显示了。'}
          </p>
          <Field label="知识讲解（一行一栏，写成“栏目名：内容”，没有就空着）" {...(badLesson && { error: badLesson })}>
            {(control) => (
              <textarea {...control} rows={7} placeholder={'是什么：……\n和什么有关：……\n容易弄错：……'} value={value.lesson ?? lessonNow} onInput={(event) => change({ lesson: event.currentTarget.value })} />
            )}
          </Field>
          <Field label="讲一讲的关键词（用顿号隔开，空着就自动挑）">
            {(control) => (
              <input {...control} type="text" autocomplete="off" placeholder={plainFractions(auto.keywords)} value={value.keywords ?? ''} onInput={(event) => change({ keywords: event.currentTarget.value })} />
            )}
          </Field>
          <Field label="参考讲解（孩子讲完才看得到，空着就用知识讲解或说明、例子拼）">
            {(control) => (
              <textarea {...control} rows={5} placeholder={plainFractions(auto.telling)} value={value.telling ?? ''} onInput={(event) => change({ telling: event.currentTarget.value })} />
            )}
          </Field>
          {!english && subject !== 'chinese' && <LabSelect value={value.lab} onChange={(next) => change({ lab: next })} />}
          {lab && (
            <Button variant="soft" onClick={() => setLooking(true)}>
              先打开看看
            </Button>
          )}
          {node && (
            <details>
              <summary>藏起来、{node.custom ? '删除' : '恢复原来的内容'}</summary>
              <p>藏起来以后孩子看不到，学习进度保留，随时可以在“内容”里放回来。</p>
              <div class="row">
                <Button variant="soft" disabled={save.busy} onClick={() => void run(() => setHidden(node.id, true))}>
                  藏起来
                </Button>
                {node.custom ? (
                  <ConfirmButton confirm="再点一次，连题目一起删除" disabled={save.busy} onConfirm={() => void run(() => dropNode(node.id))}>
                    删除
                  </ConfirmButton>
                ) : (
                  <ConfirmButton confirm="再点一次，改过的都不要了" disabled={!node.changed || save.busy} onConfirm={() => void run(() => restoreOriginal(node.id))}>
                    恢复原来的内容
                  </ConfirmButton>
                )}
              </div>
            </details>
          )}
          <div class="sheet-foot">
            {save.error}
            {leaving.question}
            <Button type="submit" wide disabled={save.busy}>
              存好
            </Button>
          </div>
        </form>
      </Sheet>
      {looking && lab && <LabSheet lab={lab} onClose={() => setLooking(false)} />}
    </>
  );
}
