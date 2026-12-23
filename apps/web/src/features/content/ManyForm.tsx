import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { Button, Notice } from '../../ui/index.ts';
import { storeEntry, type Entry } from '../../usecases/content/entry.ts';
import { Restored, useDraft, useLeave } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';
import { EntryTable, type Column } from './EntryTable.tsx';

interface Props<K extends string> {
  /** 没存的内容按这个留着 */
  draftKey: string;
  label: string;
  /** “个知识点”“道题” */
  unit: string;
  columns: Column<K>[];
  check: (rows: Record<K, string>[]) => Entry;
  /** 新加了几个 */
  added: (entry: Entry) => number;
  /** 离开的按钮写什么 */
  leaveLabel: string;
  onLeave: () => void;
  /** 表格上面的说明和选项 */
  children?: ComponentChildren;
}

/** 填一张表，一次加很多个。有问题的行当场标出来，没问题的才能存 */
export function ManyForm<K extends string>({ draftKey, label, unit, columns, check, added, leaveLabel, onLeave, children }: Props<K>) {
  const draft = useDraft<Record<K, string>[]>(draftKey, () => []);
  const [tried, setTried] = useState(false);
  const save = useSave();
  const leaving = useLeave(draft.dirty, () => {
    draft.forget();
    onLeave();
  });
  const entry = useMemo(() => check(draft.value), [draft.value, check]);
  const count = added(entry);
  const wrong = entry.errors.size;
  // 正在写的最后一行多半还没写完，先不说它；点了“存好”再全部说
  const last = draft.value.findLastIndex((row) => columns.some(({ key }) => row[key].trim()));
  const problems = new Map([...entry.errors].filter(([i]) => tried || i !== last));

  const submit = async (event: Event) => {
    event.preventDefault();
    setTried(true);
    if (count === 0 || wrong > 0) return;
    if (!(await save.run(() => storeEntry(entry)))) return;
    draft.forget();
    onLeave();
  };

  return (
    <form class="edit" onSubmit={submit}>
      {draft.restored && <Restored />}
      {children}
      <EntryTable label={label} columns={columns} rows={draft.value} problems={problems} notes={entry.warnings} onChange={draft.set} />
      <div class="sheet-foot">
        {save.error}
        {leaving.question}
        {tried && wrong > 0 && <Notice tone="bad">有 {wrong} 行还要改，看表里红色的字</Notice>}
        <div class="row">
          <Button type="submit" disabled={(count === 0 && wrong === 0) || save.busy}>
            {count > 0 && wrong === 0 ? `存好这 ${count} ${unit}` : '存好'}
          </Button>
          <Button variant="soft" onClick={leaving.request}>
            {leaveLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
