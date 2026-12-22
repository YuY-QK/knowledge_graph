import type { GraphNode, Json, QuizSpec } from '@kg/core';
import { generateQuestions, quizTemplates, type ParamSpec } from '@kg/templates';
import { useMemo, useState } from 'preact/hooks';
import { Button, Checkbox, Field, Notice } from '../../ui/index.ts';
import { storeQuizzes } from '../../usecases/content/edit.ts';
import { Restored, useDraft, useLeave } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';
import { Samples } from './Samples.tsx';

type Params = Record<string, Json>;

const defaults = (template: string): Params =>
  Object.fromEntries((quizTemplates.get(template)?.params ?? []).map((spec) => [spec.key, spec.default as Json]));

/** 空着的数字框记成 null，检查参数时会说该填什么 */
const readNumber = (text: string): Json => (text.trim() === '' ? null : Number(text));
const show = (value: Json | undefined) => (typeof value === 'number' ? value : '');

function Param({ spec, value, onChange }: { spec: ParamSpec; value: Json | undefined; onChange: (value: Json) => void }) {
  const number = (label: string, now: Json | undefined, change: (value: Json) => void) => (
    <Field label={label}>
      {(control) => (
        <input
          {...control}
          type="number"
          inputMode="numeric"
          {...('min' in spec && { min: spec.min, max: spec.max })}
          value={show(now)}
          onInput={(event) => change(readNumber(event.currentTarget.value))}
        />
      )}
    </Field>
  );
  switch (spec.kind) {
    case 'number':
      return number(spec.label, value, onChange);
    case 'range': {
      const [from, to] = Array.isArray(value) ? value : [];
      return (
        <div class="two">
          {number(`${spec.label}：从`, from, (next) => onChange([next, to ?? null]))}
          {number(`${spec.label}：到`, to, (next) => onChange([from ?? null, next]))}
        </div>
      );
    }
    case 'choice':
      return (
        <Field label={spec.label}>
          {(control) => (
            <select {...control} value={String(value)} onChange={(event) => onChange(event.currentTarget.value)}>
              {spec.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      );
    case 'multi': {
      const chosen = Array.isArray(value) ? value : [];
      return (
        <fieldset class="ticks">
          <legend>{spec.label}</legend>
          {spec.options.map((option) => (
            <Checkbox
              key={option.value}
              label={option.label}
              checked={chosen.includes(option.value)}
              // 按说明里的顺序存，勾选的先后不影响结果
              onChange={(on) => onChange(spec.options.map((o) => o.value).filter((o) => (o === option.value ? on : chosen.includes(o))))}
            />
          ))}
        </fieldset>
      );
    }
    case 'toggle':
      return <Checkbox label={spec.label} checked={value === true} onChange={onChange} />;
  }
}

interface Props {
  node: GraphNode;
  /** 改第几个；没有就是新加 */
  index: number | undefined;
  onDone: () => void;
}

/** 选自动题型、填参数，当场看出来的题 */
export function QuizForm({ node, index, onDone }: Props) {
  const old = index === undefined ? undefined : node.quizzes[index];
  const draft = useDraft<{ template: string; params: Params }>(`quiz/${node.id}/${index ?? 'new'}`, () => ({
    template: old?.template ?? '',
    params: { ...(old && defaults(old.template)), ...(old?.params as Params | undefined) },
  }));
  const [round, setRound] = useState(0);
  const save = useSave();
  const leave = () => {
    draft.forget();
    onDone();
  };
  const leaving = useLeave(draft.dirty, leave);
  const { template: id, params } = draft.value;
  const template = quizTemplates.get(id);
  // 错误含义是跟着题型走的，换了题型就不留
  const quiz: QuizSpec = { template: id, params, ...(old?.mistakes && old.template === id && { mistakes: old.mistakes }) };
  const set = useMemo(
    () => (template ? generateQuestions({ quizzes: [quiz], count: 5, random: Math.random }) : null),
    [JSON.stringify(quiz), round],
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
      <h3>{old ? '改自动题型' : '加一个自动题型'}</h3>
      {draft.restored && <Restored />}
      <Field label="题型">
        {(control) => (
          <select {...control} value={id} onChange={(event) => draft.set({ template: event.currentTarget.value, params: defaults(event.currentTarget.value) })}>
            <option value="">点这里选</option>
            {[...quizTemplates.values()].map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      {template && <p class="muted">{template.description}</p>}
      {template?.params.map((spec) => (
        <Param key={spec.key} spec={spec} value={params[spec.key]} onChange={(value) => draft.set({ template: id, params: { ...params, [spec.key]: value } })} />
      ))}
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
