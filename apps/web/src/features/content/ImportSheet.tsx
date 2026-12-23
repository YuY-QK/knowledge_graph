import { useState } from 'preact/hooks';
import { Button, Checkbox, Notice, Sheet } from '../../ui/index.ts';
import { BadWorkbook, previewImport, readSheets, runImport, saveTemplate, undoImport, type ImportPlan, type Sheet as Table } from '../../usecases/content/import.ts';
import { booksOf, type RowMessage } from '../../usecases/content/plan.ts';
import { useSave } from '../common/useSave.tsx';
import { FileButton } from '../common/FileButton.tsx';
import './content.css';

type Step =
  | { type: 'pick'; problem?: string }
  | { type: 'preview'; name: string; sheets: Table[]; plan: ImportPlan }
  | { type: 'done'; plan: ImportPlan }
  | { type: 'undone' };

const count = ({ nodes, questions }: ImportPlan, key: 'added' | 'updated' | 'same') => ({ nodes: nodes[key], questions: questions[key] });
const both = ({ nodes, questions }: { nodes: number; questions: number }) =>
  [nodes > 0 && `${nodes} 个知识点`, questions > 0 && `${questions} 道题`].filter(Boolean).join('、');

/** 一键导入：选文件 → 看要改什么、哪里不对 → 导入 → 不满意可以撤销 */
export function ImportSheet({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>({ type: 'pick' });
  const [hide, setHide] = useState(false);
  const [reading, setReading] = useState(false);
  const save = useSave();

  const read = async (file: File) => {
    setReading(true);
    // 上一个文件的问题不要留在屏幕上
    setStep((now) => (now.type === 'pick' ? { type: 'pick' } : now));
    try {
      const sheets = await readSheets(file);
      setHide(false);
      setStep({ type: 'preview', name: file.name, sheets, plan: previewImport(sheets) });
    } catch (error) {
      setStep({ type: 'pick', problem: error instanceof BadWorkbook ? error.message : '这个文件读不出来，换一个试试' });
    } finally {
      setReading(false);
    }
  };
  const pick = (label: string, variant: 'primary' | 'soft') => (
    <FileButton label={reading ? '正在读…' : label} variant={variant} disabled={reading || save.busy} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onPick={(file) => void read(file)} />
  );

  if (step.type === 'pick') {
    return (
      <Sheet title="导入表格" onClose={onClose}>
        <div class="edit">
          {step.problem && <Notice tone="bad">{step.problem}</Notice>}
          <ol class="steps">
            <li>下载模板，用 Excel、WPS 或 Numbers 填“知识点”和“题目”两张表。第一张表是填写说明。</li>
            <li>也可以把模板和课本目录、练习题的照片一起交给别人或 AI 来填。</li>
            <li>存成 .xlsx，回到这里选它。导入前会先告诉你要加什么、哪一行有问题。</li>
          </ol>
          <div class="row">
            {pick('选填好的表格', 'primary')}
            <Button variant="soft" disabled={save.busy} onClick={() => void save.run(saveTemplate)}>
              下载模板
            </Button>
          </div>
          {save.error}
        </div>
      </Sheet>
    );
  }

  if (step.type === 'preview') {
    const { plan, sheets } = step;
    const nothing = plan.changes.length === 0;
    const run = async () => {
      let plan: ImportPlan | undefined;
      if (await save.run(async () => (plan = await runImport(sheets, hide)))) setStep({ type: 'done', plan: plan! });
    };
    const lines = [
      ['新加', both(count(plan, 'added'))],
      ['更新', both(count(plan, 'updated'))],
      ['和现在一样，不动', both(count(plan, 'same'))],
    ].filter(([, text]) => text);
    return (
      <Sheet title="导入前看一看" closeOnBackdrop={false} onClose={onClose}>
        <div class="edit">
          <p class="muted">{step.name}</p>
          {lines.length > 0 ? (
            <ul class="counts">
              {lines.map(([label, text]) => (
                <li key={label}>
                  {label}：<b>{text}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p>没有能导入的内容。</p>
          )}
          <Names label="新加的知识点" names={plan.titles.added} />
          <Names label="要更新的知识点" names={plan.titles.updated} />
          <Messages tone="bad" title={`${plan.errors.length} 行有问题，不会导入`} list={plan.errors} />
          <Messages tone="normal" title={`${plan.warnings.length} 处要留意，会照样导入`} list={plan.warnings} />
          {plan.extra.length > 0 && (
            <>
              <Checkbox
                label={`把${booksOf(plan.extra)}里表格没写到的 ${plan.extra.length} 个知识点藏起来`}
                checked={hide}
                onChange={setHide}
              />
              <Names label="表格没写到的" names={plan.extra.map(({ title }) => title)} />
            </>
          )}
          <div class="sheet-foot">
            {save.error}
            <div class="row">
              <Button disabled={save.busy || (nothing && !hide)} onClick={() => void run()}>
                {nothing && !hide ? '没有要改的' : save.busy ? '正在导入…' : '导入'}
              </Button>
              {pick('换一个表格', 'soft')}
            </div>
          </div>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="导入表格" onClose={onClose}>
      <div class="edit">
        {step.type === 'undone' ? (
          <Notice tone="good" title="已经撤销，和导入前一样了" />
        ) : (
          <>
            <Notice tone="good" title="导入好了">
              {[
                [both(count(step.plan, 'added')), '新加了 '],
                [both(count(step.plan, 'updated')), '更新了 '],
              ]
                .filter(([text]) => text)
                .map(([text, verb]) => verb! + text)
                .join('，') || '已经按表格改好了'}
              {step.plan.errors.length > 0 && `。还有 ${step.plan.errors.length} 行有问题，没有导入，改好后可以再导入一次。`}
            </Notice>
            <Messages tone="bad" title="没有导入的" list={step.plan.errors} />
          </>
        )}
        {save.error}
        <div class="row">
          <Button onClick={onClose}>{step.type === 'done' ? '去看看' : '关掉'}</Button>
          {step.type === 'done' && (
            <Button variant="soft" disabled={save.busy} onClick={() => void save.run(undoImport).then((ok) => ok && setStep({ type: 'undone' }))}>
              撤销这次导入
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

function Names({ label, names }: { label: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <details>
      <summary>
        {label}（{names.length}）
      </summary>
      <p>{names.join('、')}</p>
    </details>
  );
}

/** 先列这么多，其余的展开看 */
const FIRST = 8;

function Messages({ tone, title, list }: { tone: 'bad' | 'normal'; title: string; list: RowMessage[] }) {
  const [all, setAll] = useState(false);
  if (list.length === 0) return null;
  return (
    <Notice tone={tone} title={title}>
      <ul class="messages">
        {(all ? list : list.slice(0, FIRST)).map(({ sheet, row, message }, i) => (
          <li key={i}>
            “{sheet}”第 {row} 行：{message}
          </li>
        ))}
      </ul>
      {list.length > FIRST && !all && (
        <Button variant="text" onClick={() => setAll(true)}>
          全部列出来（{list.length}）
        </Button>
      )}
    </Notice>
  );
}
