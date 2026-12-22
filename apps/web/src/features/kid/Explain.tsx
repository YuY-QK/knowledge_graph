import type { ExplainMode, GraphNode, Kid } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Field, Notice, OptionGroup, Sheet } from '../../ui/index.ts';
import { handIn } from '../../usecases/family/explain.ts';
import { Restored, useDraft, useLeave } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';

/** 讲一讲：当面讲给家长听，或者写下来，交给家长评价 */
export function Explain({ kid, node, onClose }: { kid: Kid; node: GraphNode; onClose: () => void }) {
  // 一年级还不太会写字，默认当面讲
  const draft = useDraft<{ mode: ExplainMode; text: string }>(`explain/${kid.id}/${node.id}`, () => ({ mode: kid.grade <= 1 ? 'talk' : 'text', text: '' }));
  const [done, setDone] = useState(false);
  const save = useSave();
  const { mode, text } = draft.value;
  const written = text.trim() !== '';
  const leave = () => {
    draft.forget();
    onClose();
  };
  const leaving = useLeave(written && !done, leave);

  const submit = async () => {
    if (await save.run(() => handIn({ kid: kid.id, node: node.id, mode, text }))) {
      draft.forget();
      setDone(true);
    }
  };

  return (
    <Sheet title={`讲一讲 · ${node.title}`} closeOnBackdrop={false} onClose={leaving.request}>
      {done ? (
        <div class="explain">
          <Notice tone="good" title={mode === 'talk' ? '讲完啦！' : '交好了！'}>
            等家长评价。先存在这台设备上，家长点右上角的“家长”就能看到。
          </Notice>
          <Button wide onClick={onClose}>
            好的
          </Button>
        </div>
      ) : (
        <div class="explain">
          {draft.restored && <Restored />}
          <OptionGroup
            label="怎么讲"
            value={mode}
            onChange={(next) => draft.set({ mode: next, text })}
            options={[
              { value: 'talk', label: '当面讲给家长听' },
              { value: 'text', label: '写下来' },
            ]}
          />
          <p>像小老师一样讲一讲：</p>
          <ul>
            <li>它是什么意思？</li>
            <li>要怎么做？为什么？</li>
            <li>自己举一个例子。</li>
          </ul>
          {mode === 'text' && (
            <Field label="写在这里，也可以用键盘上的话筒说">
              {(control) => (
                <textarea {...control} rows={6} value={text} onInput={(event) => draft.set({ mode, text: event.currentTarget.value })} />
              )}
            </Field>
          )}
          <div class="sheet-foot">
            {save.error}
            {leaving.question}
            <Button wide disabled={save.busy || (mode === 'text' && !written)} onClick={() => void submit()}>
              {mode === 'talk' ? '我讲完了' : '交给家长'}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
