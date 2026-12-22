import type { GraphNode, OwnQuestion, QuestionDoc } from '@kg/core';
import { generateQuestions, isVaried, ownProblem, plainFractions, tidyFractions } from '@kg/templates';
import { useMemo } from 'preact/hooks';
import { Button, Field, Notice } from '../../ui/index.ts';
import { storeQuestion } from '../../usecases/content/edit.ts';
import { Restored, useDraft, useLeave } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';
import { Samples } from './Samples.tsx';

interface Draft {
  prompt: string;
  answer: string;
  wrong: [string, string, string];
  hint: string;
  vars: string;
}

interface Props {
  node: GraphNode;
  /** 没有就是出新题 */
  question: QuestionDoc | undefined;
  onDone: () => void;
}

const toQuestion = ({ prompt, answer, wrong, hint, vars }: Draft): OwnQuestion => ({
  prompt: tidyFractions(prompt.trim()),
  answer: tidyFractions(answer.trim()),
  wrong: wrong.map((text) => tidyFractions(text.trim())).filter(Boolean),
  ...(hint.trim() && { hint: tidyFractions(hint.trim()) }),
  ...(vars.trim() && { vars: vars.trim() }),
});

/** 自己出一道题。写的时候下面就能看到做题时的样子 */
export function QuestionForm({ node, question, onDone }: Props) {
  const draft = useDraft<Draft>(`question/${node.id}/${question?.id ?? 'new'}`, () => {
    const wrong = (question?.wrong ?? []).map(plainFractions);
    return {
      prompt: plainFractions(question?.prompt ?? ''),
      answer: plainFractions(question?.answer ?? ''),
      wrong: [wrong[0] ?? '', wrong[1] ?? '', wrong[2] ?? ''],
      hint: plainFractions(question?.hint ?? ''),
      vars: question?.vars ?? '',
    };
  });
  const save = useSave();
  const leave = () => {
    draft.forget();
    onDone();
  };
  const leaving = useLeave(draft.dirty, leave);
  const { value } = draft;
  const change = (part: Partial<Draft>) => draft.set({ ...value, ...part });

  const own = toQuestion(value);
  const key = JSON.stringify(own);
  const { problem, samples } = useMemo(() => {
    const found = ownProblem(own);
    if (found) return { problem: found, samples: [] };
    return { problem: null, samples: generateQuestions({ quizzes: [], own: [own], count: isVaried(own) ? 3 : 1, random: Math.random }).questions };
  }, [key]);

  const submit = async (event: Event) => {
    event.preventDefault();
    if (problem) return;
    if (await save.run(() => storeQuestion(node.id, { ...own, ...(question && { id: question.id }) }))) leave();
  };

  const text = (label: string, key: 'answer' | 'hint' | 'vars') => (
    <Field label={label}>
      {(control) => (
        <input {...control} type="text" autocomplete="off" value={value[key]} onInput={(event) => change({ [key]: event.currentTarget.value })} />
      )}
    </Field>
  );

  return (
    <form class="edit" onSubmit={submit}>
      <h3>{question ? '改题目' : '出一道题'}</h3>
      {draft.restored && <Restored />}
      <Field label="题目">
        {(control) => <textarea {...control} rows={3} value={value.prompt} onInput={(event) => change({ prompt: event.currentTarget.value })} />}
      </Field>
      {text('正确答案', 'answer')}
      <div class="three">
        {value.wrong.map((one, i) => (
          <Field key={i} label={`错误答案 ${i + 1}`}>
            {(control) => (
              <input
                {...control}
                type="text"
                autocomplete="off"
                value={one}
                onInput={(event) => change({ wrong: value.wrong.with(i, event.currentTarget.value) as Draft['wrong'] })}
              />
            )}
          </Field>
        ))}
      </div>
      <p class="muted">答案里有数字，或者是“对”“错”时，错误答案可以不写，会自动配。分数直接写 1/2。</p>
      {text('答错时的提示（可以不写）', 'hint')}
      {text('数字范围（想让题目每次换数才写）', 'vars')}
      <details>
        <summary>怎么让一道题变成很多道</summary>
        <p>把会变的数写成方括号加字母，再写上范围。例如：</p>
        <ul>
          <li>题目：[a] + [b] = ？</li>
          <li>正确答案：[a+b]</li>
          <li>数字范围：a=2~9；b=2~9；a+b&gt;10</li>
        </ul>
        <p>方括号里可以写算式，方括号外面的字照原样显示。得数是负数或除不尽的，不会出。</p>
      </details>
      <h4>做题时的样子</h4>
      {problem ? <p class="muted">{problem}</p> : <Samples questions={samples} />}
      <div class="sheet-foot">
        {save.error}
        {leaving.question}
        <div class="row">
          <Button type="submit" disabled={problem !== null || save.busy}>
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
