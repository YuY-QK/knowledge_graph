import { kidNameProblem, MAX_KID_NAME, scopeGrade, type Graph, type Kid } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Field, Notice, Sheet } from '../../ui/index.ts';
import { storeKid } from '../../usecases/family/parent.ts';
import { gradeName } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import './family.css';

interface Props {
  /** 没有就是新添加 */
  kid: Kid | undefined;
  graph: Graph;
  /** isNew 是新添加的；upgraded 是改了年级 */
  onSaved: (id: string, change: { isNew: boolean; upgraded: boolean }) => void;
  onClose: () => void;
}

export function KidProfile({ kid: given, graph, onSaved, onClose }: Props) {
  const [kid] = useState(given);
  const [name, setName] = useState(kid?.name ?? '');
  const [grade, setGrade] = useState(kid?.grade ?? 1);
  const [problem, setProblem] = useState<string | null>(null);
  const save = useSave();
  const dirty = name !== (kid?.name ?? '') || grade !== (kid?.grade ?? 1);
  const shown = scopeGrade(graph, grade);

  const submit = async (event: Event) => {
    event.preventDefault();
    const found = kidNameProblem(name);
    setProblem(found);
    if (found) return;
    let id = '';
    if (await save.run(async () => (id = await storeKid({ ...(kid && { id: kid.id }), name, grade })))) {
      onSaved(id, { isNew: !kid, upgraded: kid !== undefined && kid.grade !== grade });
    }
  };

  return (
    <Sheet title={kid ? '改昵称和年级' : '添加孩子'} closeOnBackdrop={!dirty} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label={`昵称（最多 ${MAX_KID_NAME} 个字）`} {...(problem && { error: problem })}>
          {(control) => (
            <input
              {...control}
              type="text"
              autocomplete="off"
              value={name}
              onInput={(event) => {
                setName(event.currentTarget.value);
                setProblem(null);
              }}
            />
          )}
        </Field>
        <Field label="年级">
          {(control) => (
            <select {...control} value={grade} onChange={(event) => setGrade(Number(event.currentTarget.value))}>
              {Array.from({ length: 9 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {gradeName(i + 1)}
                </option>
              ))}
            </select>
          )}
        </Field>
        {shown !== grade ? (
          <Notice>
            {gradeName(grade)}的知识点还没加进来，先显示到{gradeName(shown)}。
          </Notice>
        ) : (
          grade <= 2 && <p class="pin-hint">一、二年级会用大字、大按钮，题目可以朗读。</p>
        )}
        {save.error}
        <Button type="submit" wide disabled={save.busy}>
          {kid ? '存好' : '下一步：学到哪了'}
        </Button>
      </form>
    </Sheet>
  );
}
