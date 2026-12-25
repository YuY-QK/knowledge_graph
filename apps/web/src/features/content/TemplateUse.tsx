import { ALL_BOOKS, bookOrder, MAX_TITLE, ownTemplate, titleProblem, type Book, type Family, type Graph } from '@kg/core';
import { findTemplate, generateQuestions } from '@kg/templates';
import { useMemo, useState } from 'preact/hooks';
import { Button, Field, Icon, Notice, OptionGroup, Sheet } from '../../ui/index.ts';
import { addQuiz, quizOf, storeNode } from '../../usecases/content/edit.ts';
import { BookSelect } from '../common/BookSelect.tsx';
import { NodeSelect } from '../common/NodeSelect.tsx';
import { useSave } from '../common/useSave.tsx';
import { defaults, ParamFields, type Params } from './ParamFields.tsx';
import { Samples } from './Samples.tsx';
import './content.css';

interface Props {
  family: Family;
  graph: Graph;
  template: string;
  /** 新建知识点时先选好的那一册 */
  book: Book;
  onClose: () => void;
  /** 去看这个知识点的题目 */
  onOpen: (node: string) => void;
}

/** 把一个模板用到知识点上：新建一个，或加到已有的。存好后留在这里，方便接着用 */
export function TemplateUse({ family, graph, template: id, book: first, onClose, onOpen }: Props) {
  const { templates } = family;
  const found = findTemplate(id, templates);
  const specs = found.ok ? found.template.params : [];
  const [where, setWhere] = useState<'new' | 'old'>('new');
  const [name, setName] = useState('');
  const [book, setBook] = useState(bookOrder(first));
  const [picked, setPicked] = useState<string[]>([]);
  const [params, setParams] = useState<Params>(() => defaults(specs));
  const [round, setRound] = useState(0);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const save = useSave();
  const quiz = quizOf(id, params, templates);
  const set = useMemo(() => generateQuestions({ quizzes: [quiz], templates, count: 4, random: Math.random }), [JSON.stringify(quiz), templates, round]);
  const badName = titleProblem(graph, name);
  const problem = set.problems.length > 0 ? set.problems.join('；') : null;
  const titleOf = (one: string) => graph.byId.get(one)?.title ?? '';

  const submit = async (event: Event) => {
    event.preventDefault();
    setTried(true);
    if (problem || (where === 'new' ? badName : picked.length === 0)) return;
    let saved = picked;
    const run = async () => {
      if (where === 'old') return addQuiz(picked, quiz);
      const own = templates.find((one) => id === ownTemplate(one.id));
      const summary = own?.card.summary || (own?.body.kind === 'formula' ? own.body.formula : '');
      const doc = { title: name, book: ALL_BOOKS.find((one) => bookOrder(one) === book) ?? first, requires: [], summary, example: '', keyPoints: own?.card.keyPoints ?? [], quizzes: [quiz] };
      saved = [await storeNode({ doc })];
      return saved;
    };
    if (!(await save.run(run))) return;
    setDone(saved);
    setName('');
    setPicked([]);
    setTried(false);
  };
  // 又开始填下一个了，上一个的结果就不再占地方
  const filling = name !== '' || picked.length > 0;

  return (
    <Sheet title={`用模板 · ${found.ok ? found.template.name : ''}`} wide closeOnBackdrop={!name && picked.length === 0} onClose={onClose}>
      <form class="edit split" onSubmit={submit}>
        <div>
          <section class="step">
            <h3>
              <i aria-hidden="true">1</i>
              用在哪里
            </h3>
            <OptionGroup label="用在哪里" value={where} onChange={setWhere} options={[{ value: 'new', label: '新建知识点' }, { value: 'old', label: '已有的知识点' }]} />
            {where === 'new' ? (
              <>
                <Field label={`名字（最多 ${MAX_TITLE} 个字）`} {...((tried || name) && badName && { error: badName })}>
                  {(control) => <input {...control} type="text" autocomplete="off" value={name} onInput={(event) => setName(event.currentTarget.value)} />}
                </Field>
                <BookSelect value={book} onChange={setBook} />
              </>
            ) : (
              <>
                {picked.length > 0 && (
                  <div class="picked">
                    {picked.map((one) => (
                      <button type="button" key={one} aria-label={`去掉：${titleOf(one)}`} onClick={() => setPicked(picked.filter((other) => other !== one))}>
                        {titleOf(one)}
                        <Icon name="close" />
                      </button>
                    ))}
                  </div>
                )}
                <NodeSelect
                  label="选知识点，可以选几个"
                  nodes={graph.nodes.filter((node) => !picked.includes(node.id))}
                  value=""
                  error={tried && picked.length === 0 ? '先选一个知识点' : undefined}
                  onChange={(one) => one && setPicked([...picked, one])}
                />
              </>
            )}
          </section>
          {specs.length > 0 && (
            <section class="step">
              <h3>
                <i aria-hidden="true">2</i>
                在这里怎么出题
              </h3>
              <ParamFields specs={specs} params={params} onChange={setParams} />
            </section>
          )}
        </div>
        <aside>
          <div class="heading">
            <h3>出来的题</h3>
            {!problem && (
              <Button variant="text" onClick={() => setRound(round + 1)}>
                换几道
              </Button>
            )}
          </div>
          {problem ? <Notice tone="bad">{problem}</Notice> : <Samples questions={set.questions} />}
        </aside>
        <div class="sheet-foot">
          {save.error}
          {done.length > 0 && !filling && (
            <Notice tone="good" title={`已经用到「${done.map(titleOf).join('」「')}」`}>
              可以接着用到下一个。
              {done.length === 1 && (
                <Button variant="text" onClick={() => onOpen(done[0]!)}>
                  看它的题目
                </Button>
              )}
            </Notice>
          )}
          <div class="row">
            <Button type="submit" disabled={problem !== null || save.busy}>
              存好
            </Button>
            <Button variant="soft" onClick={onClose}>
              关闭
            </Button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
