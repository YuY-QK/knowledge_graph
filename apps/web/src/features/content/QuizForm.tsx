import type { GraphNode, QuizSpec, TemplateDoc } from '@kg/core';
import { findTemplate, generateQuestions } from '@kg/templates';
import { useMemo, useState } from 'preact/hooks';
import { Button, Notice } from '../../ui/index.ts';
import { quizOf, storeQuizzes } from '../../usecases/content/edit.ts';
import { Restored, useDraft, useLeave } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';
import { defaults, ParamFields, type Params } from './ParamFields.tsx';
import { Samples } from './Samples.tsx';
import { TemplateSelect } from './TemplateSelect.tsx';

interface Props {
  node: GraphNode;
  /** 全部自己做的模板 */
  templates: readonly TemplateDoc[];
  /** 改第几个；没有就是新加 */
  index: number | undefined;
  /** 没有合适的，新建一个 */
  onNew: () => void;
  onDone: () => void;
}

/** 给知识点选一个模板、填这里用的范围，当场看出来的题 */
export function QuizForm({ node, templates, index, onNew, onDone }: Props) {
  const specsOf = (id: string) => {
    const found = findTemplate(id, templates);
    return found.ok ? found.template.params : [];
  };
  const old = index === undefined ? undefined : node.quizzes[index];
  const draft = useDraft<{ template: string; params: Params }>(`quiz/${node.id}/${index ?? 'new'}`, () => ({
    template: old?.template ?? '',
    params: { ...(old && defaults(specsOf(old.template))), ...(old?.params as Params | undefined) },
  }));
  const [round, setRound] = useState(0);
  const save = useSave();
  const leave = () => {
    draft.forget();
    onDone();
  };
  const leaving = useLeave(draft.dirty, leave);
  const { template: id, params } = draft.value;
  const found = id ? findTemplate(id, templates) : null;
  // 错误含义是跟着模板走的，换了模板就不留
  const quiz: QuizSpec = { ...quizOf(id, params, templates), ...(old?.mistakes && old.template === id && { mistakes: old.mistakes }) };
  const set = useMemo(
    () => (id ? generateQuestions({ quizzes: [quiz], templates, count: 5, random: Math.random }) : null),
    [JSON.stringify(quiz), round, templates],
  );
  const ready = set !== null && set.problems.length === 0;

  const submit = async (event: Event) => {
    event.preventDefault();
    if (!ready) return;
    const quizzes = index === undefined ? [...node.quizzes, quiz] : node.quizzes.with(index, quiz);
    if (await save.run(() => storeQuizzes(node.id, quizzes))) leave();
  };

  return (
    <form class="edit" onSubmit={submit}>
      <h3>{old ? '改在这里怎么出题' : '用一个模板'}</h3>
      {draft.restored && <Restored />}
      <TemplateSelect templates={templates} value={id} onChange={(next) => draft.set({ template: next, params: defaults(specsOf(next)) })} />
      {!id && (
        <p>
          没有合适的？
          <Button variant="text" onClick={onNew}>
            新建一个模板
          </Button>
        </p>
      )}
      {found?.ok && (
        <>
          {found.template.description && <p class="muted">{found.template.description}</p>}
          <ParamFields specs={found.template.params} params={params} onChange={(next) => draft.set({ template: id, params: next })} />
        </>
      )}
      {set && (
        <>
          <div class="heading">
            <h4>出来的题</h4>
            {ready && (
              <Button variant="text" onClick={() => setRound(round + 1)}>
                换几道
              </Button>
            )}
          </div>
          {ready ? <Samples questions={set.questions} /> : <Notice tone="bad">{set.problems.join('；')}</Notice>}
        </>
      )}
      <div class="sheet-foot">
        {save.error}
        {leaving.question}
        <div class="row">
          <Button type="submit" disabled={!ready || save.busy}>
            存好
          </Button>
          <Button variant="soft" onClick={leaving.request}>
            返回
          </Button>
        </div>
      </div>
    </form>
  );
}
