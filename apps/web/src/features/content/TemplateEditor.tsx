import { MAX_TITLE, templateNameProblem, templateUsers, type Family, type Graph } from '@kg/core';
import { formulaNames } from '@kg/templates';
import type { ComponentChildren } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { Button, Field, Notice, Sheet } from '../../ui/index.ts';
import { storeTemplate } from '../../usecases/content/edit.ts';
import { Restored, useDraft, useLeave } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';
import { EntryTable } from './EntryTable.tsx';
import { FigureField } from './FigureField.tsx';
import { Samples } from './Samples.tsx';
import { askLabels, CATEGORIES, nextLetter, promptLetter, readDraft, rowsOf, sampleQuestions, STARTERS, toDraft, withRow, type Category, type NumberRow, type TemplateDraft } from './templateDraft.ts';
import './content.css';

interface Props {
  family: Family;
  graph: Graph;
  /** 没有就是新建 */
  id: string | undefined;
  /** 照着哪个做 */
  copy: string | undefined;
  /** 存好后用在这个知识点上 */
  node: string | undefined;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/** 新建或修改模板：先选哪一类，再填；旁边一直看得到出来的题 */
export function TemplateEditor({ family, graph, id, copy, node, onClose, onSaved }: Props) {
  const [source] = useState(() => family.templates.find((one) => one.id === (id ?? copy)));
  const [category, setCategory] = useState<Category | null>(null);

  if (!source && !category) {
    return (
      <Sheet title="新建模板" onClose={onClose}>
        <p class="lead">想出哪一类题？先选一类，里面有写好的例子，照着改就行。</p>
        <div class="kinds">
          {CATEGORIES.map((one) => (
            <button type="button" key={one.value} onClick={() => setCategory(one.value)}>
              <b>{one.name}</b>
              <span>{one.about}</span>
              <small>例：{one.example}</small>
            </button>
          ))}
        </div>
      </Sheet>
    );
  }
  const start = source ? { ...toDraft(source), ...(id === undefined && { name: '' }) } : STARTERS[category!];
  return (
    <Form
      key={id ?? copy ?? category}
      draftKey={`template/${id ?? copy ?? category}${id ? '' : '/new'}`}
      title={id ? `改模板 · ${source!.name}` : `新建模板 · ${CATEGORIES.find(({ value }) => value === start.category)!.name}`}
      start={start}
      users={id ? templateUsers(graph, id).length : 0}
      nameProblem={(name) => templateNameProblem(family, name, id)}
      id={id}
      node={node}
      onBack={source ? undefined : () => setCategory(null)}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

interface FormProps {
  draftKey: string;
  title: string;
  start: TemplateDraft;
  /** 几个知识点在用 */
  users: number;
  nameProblem: (name: string) => string | null;
  id: string | undefined;
  node: string | undefined;
  /** 回去重选一类 */
  onBack: (() => void) | undefined;
  onClose: () => void;
  onSaved: (id: string) => void;
}

function Form({ draftKey, title, start, users, nameProblem, id, node, onBack, onClose, onSaved }: FormProps) {
  const draft = useDraft<TemplateDraft>(draftKey, () => start);
  const [tried, setTried] = useState(false);
  const [round, setRound] = useState(0);
  const prompt = useRef<HTMLTextAreaElement>(null);
  const save = useSave();
  const { value } = draft;
  const rows = rowsOf(value);
  // 改别的地方时，把公式里几个量的字母定下来；正在改公式时不定，免得记下写了一半的名字
  const change = (part: Partial<TemplateDraft>) =>
    draft.set({ ...value, ...(value.category === 'formula' && rows.length > 0 && !('formula' in part) && { numbers: rows }), ...part });
  const leaving = useLeave(draft.dirty, () => {
    draft.forget();
    onClose();
  });

  const { input, problem } = readDraft(value);
  const key = JSON.stringify(input.body);
  const samples = useMemo(() => (problem ? [] : sampleQuestions(input, 4)), [key, problem, round]);
  const badName = nameProblem(value.name);

  const submit = async (event: Event) => {
    event.preventDefault();
    setTried(true);
    if (badName || problem) return;
    let saved = '';
    if (await save.run(async () => (saved = await storeTemplate({ ...input, ...(id !== undefined && { id }) }, node)))) {
      draft.forget();
      onSaved(saved);
    }
  };

  const text = (label: string, field: 'answer' | 'hint' | 'rules' | 'formula' | 'unit' | 'ask' | 'back' | 'summary', placeholder = '') => (
    <Field label={label}>
      {(control) => <input {...control} type="text" autocomplete="off" placeholder={placeholder} value={value[field]} onInput={(event) => change({ [field]: event.currentTarget.value })} />}
    </Field>
  );
  const addNumber = () => {
    const box = prompt.current;
    const [from, to] = [box?.selectionStart ?? value.prompt.length, box?.selectionEnd ?? value.prompt.length];
    const mark = `[${promptLetter(value)}]`;
    change({ prompt: value.prompt.slice(0, from) + mark + value.prompt.slice(to) });
    // 等新内容显示出来，光标放到后面接着打
    requestAnimationFrame(() => {
      box?.focus();
      box?.setSelectionRange(from + mark.length, from + mark.length);
    });
  };
  const letters = rows.map((one) => ({ letter: one.letter, name: one.label || `[${one.letter}]` }));
  const numbers = <Numbers rows={rows} named={value.category === 'formula'} onChange={(row) => change({ numbers: withRow(value, row) })} />;
  const rules = rows.length > 0 && text('还要满足的条件（可以不写）', 'rules', value.category === 'formula' ? `如：${rows.map((one) => one.label).slice(0, 2).join('>')}${rows.length < 2 ? '>2' : ''}` : '如：a>b；a+b>10；a是b的倍数');
  const question = (
    <>
      <Field label="题目">
        {(control) => <textarea {...control} ref={prompt} rows={3} value={value.prompt} onInput={(event) => change({ prompt: event.currentTarget.value })} />}
      </Field>
      <div class="insert">
        <Button variant="soft" onClick={addNumber}>
          加一个会变的数
        </Button>
        <span>写成 [a] 的地方，每次出题都换一个数</span>
      </div>
    </>
  );
  const answers = (
    <>
      {text('正确答案', 'answer', '如：[a+b] 或 [a+b]个')}
      <div class="three">
        {value.wrong.map((one, i) => (
          <Field key={i} label={`错误答案 ${i + 1}`}>
            {(control) => <input {...control} type="text" autocomplete="off" value={one} onInput={(event) => change({ wrong: value.wrong.with(i, event.currentTarget.value) as TemplateDraft['wrong'] })} />}
          </Field>
        ))}
      </div>
      <p class="muted">要算的写在方括号里，如 [a+b]、[a*b]、[(a+b)÷2]，外面的字照样显示。错误答案可以空着，会自动配。</p>
      {text('答错时的提示（可以不写）', 'hint')}
    </>
  );
  const figure = (optional: boolean) => (
    <FigureField value={value.visual} letters={letters} fresh={value.category === 'formula' ? null : nextLetter(value)} optional={optional} onChange={(visual) => change({ visual })} />
  );
  const asks = askLabels(input);
  const formula = formulaNames(value.formula);

  const steps: Record<Category, [string, ComponentChildren][]> = {
    number: [['写题目', question], ['会变的数', <>{numbers}{rules}</>], ['答案', answers]],
    figure: [['选图', figure(false)], ['写题目', question], ['会变的数', <>{numbers}{rules}</>], ['答案', answers]],
    formula: [
      ['写公式', (
        <>
          {text('公式', 'formula', '如：路程 = 速度 × 时间')}
          <p class="muted">用文字写就行。能用 + − × ÷ 和括号，π 按 3.14 算，平方写成 r²。{asks.length > 0 && `会考：${asks.join('、')}。`}</p>
        </>
      )],
      ['每个量', (
        <>
          {formula.ok && text(`“${formula.result}”的单位`, 'unit', '如：千米')}
          {numbers}
          {rules}
        </>
      )],
      ['配图（可以不要）', (
        <details open={value.visual !== null}>
          <summary>{value.visual ? '图上的数' : '加一张图'}</summary>
          {figure(true)}
          <p class="muted">只在求结果时显示，反过来求时不显示，免得把答案画出来。</p>
        </details>
      )],
    ],
    pairs: [
      ['填表', (
        <>
          <p class="muted">一行是一对。也可以从电子表格里复制两列，粘贴到第一格。</p>
          <EntryTable label="对照表" columns={[{ key: 'left', label: '左' }, { key: 'right', label: '右' }]} rows={value.pairs} onChange={(pairs) => change({ pairs })} />
        </>
      )],
      ['怎么问', (
        <>
          {text('看左边选右边，问题里用 [左]', 'ask', '如：[左]有几条边？')}
          {text('反过来再问一种，用 [右]（可以不写）', 'back', '如：哪个图形有[右]边？')}
        </>
      )],
    ],
  };

  return (
    <Sheet title={title} wide closeOnBackdrop={!draft.dirty} onClose={leaving.request}>
      <form class="edit split" onSubmit={submit}>
        <div>
          {draft.restored && <Restored />}
          {users > 0 && <Notice>有 {users} 个知识点在用，改了以后它们出的题都会跟着变。</Notice>}
          <Field label={`模板名字（最多 ${MAX_TITLE} 个字）`} {...((tried || value.name) && badName && { error: badName })}>
            {(control) => <input {...control} type="text" autocomplete="off" placeholder="如：两位数加一位数" value={value.name} onInput={(event) => change({ name: event.currentTarget.value })} />}
          </Field>
          {steps[value.category].map(([name, body], i) => (
            <section class="step" key={name}>
              <h3>
                <i aria-hidden="true">{i + 1}</i>
                {name}
              </h3>
              {body}
            </section>
          ))}
          <details>
            <summary>用它新建知识点时，卡片上先写好的（可以不写）</summary>
            {text('一句话说明', 'summary')}
            <Field label="要点（一行写一条）">
              {(control) => <textarea {...control} rows={3} value={value.keyPoints} onInput={(event) => change({ keyPoints: event.currentTarget.value })} />}
            </Field>
          </details>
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
          {problem ? <Notice>{problem}</Notice> : <Samples questions={samples} />}
        </aside>
        <div class="sheet-foot">
          {save.error}
          {leaving.question}
          {tried && (badName ?? problem) && <Notice tone="bad">{badName ?? problem}</Notice>}
          <div class="row">
            <Button type="submit" disabled={save.busy}>
              存好
            </Button>
            {onBack && (
              <Button variant="soft" onClick={onBack}>
                换一类
              </Button>
            )}
          </div>
        </div>
      </form>
    </Sheet>
  );
}

/** 每个会变的数一行：从几到几 */
function Numbers({ rows, named, onChange }: { rows: NumberRow[]; named: boolean; onChange: (row: NumberRow) => void }) {
  if (rows.length === 0) return <p class="muted">{named ? '写好公式，这里会列出每个量。' : '题目里还没有会变的数，每次出的都一样。'}</p>;
  return (
    <ul class={named ? 'numbers named' : 'numbers'}>
      {rows.map((row) => {
        const name = named ? row.label : `[${row.letter}]`;
        const cell = (label: string, key: 'unit' | 'from' | 'to') => (
          <label>
            <span>{label}</span>
            <input
              type="text"
              autocomplete="off"
              inputMode={key === 'unit' ? 'text' : 'decimal'}
              aria-label={`${name}：${label}`}
              value={row[key]}
              onInput={(event) => onChange({ ...row, [key]: event.currentTarget.value })}
            />
          </label>
        );
        return (
          <li key={row.letter}>
            <b>{name}</b>
            {named && cell('单位', 'unit')}
            {cell('从', 'from')}
            {cell('到', 'to')}
          </li>
        );
      })}
    </ul>
  );
}
