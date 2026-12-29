import { bookOrder, byUnit, foldProgress, subjectName, type Family, type Graph, type GraphNode, type Kid, type Subject } from '@kg/core';
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Checkbox, Field, Sheet } from '../../ui/index.ts';
import { storeLearned } from '../../usecases/family/parent.ts';
import { kidView } from '../../usecases/family/store.ts';
import { bookName } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import './family.css';

interface Props {
  kid: Kid;
  /** 勾哪一科；family 和 graph 只有这一科的 */
  subject: Subject;
  family: Family;
  graph: Graph;
  /** 新添加或刚改过年级：没有记录的知识点，比他年级低的先勾上 */
  guess: boolean;
  onSaved: () => void;
  /** 拿不准，改成让孩子做题摸底 */
  onPlacement: () => void;
  onClose: () => void;
}

export function Learned({ kid, subject, family, graph, guess, onSaved, onPlacement, onClose }: Props) {
  const events = family.events.filter((event) => event.kid === kid.id);
  const progress = foldProgress(events);
  // 更低年级的也都列出来，不然那几册看着像没学完
  const visible = new Set(kidView(kid, subject).visible);
  const nodes = graph.nodes.filter((node) => visible.has(node.id) || node.book.grade < kid.grade);
  const was = (id: string) => progress.get(id)?.learned ?? false;
  const [ticked, setTicked] = useState(() => {
    const fill = guess || events.length === 0;
    return new Set(nodes.filter((n) => progress.get(n.id)?.learned ?? (fill && n.book.grade < kid.grade)).map((n) => n.id));
  });
  const save = useSave();
  const changes = new Map(nodes.filter((n) => ticked.has(n.id) !== was(n.id)).map((n) => [n.id, ticked.has(n.id)]));

  const books = new Map<number, GraphNode[]>();
  for (const node of [...nodes].sort((a, b) => bookOrder(a.book) - bookOrder(b.book))) {
    books.set(bookOrder(node.book), [...(books.get(bookOrder(node.book)) ?? []), node]);
  }

  const set = (ids: string[], on: boolean) => {
    const next = new Set(ticked);
    for (const id of ids) on ? next.add(id) : next.delete(id);
    setTicked(next);
  };

  /** 学到这一颗：它和前面的都勾上，后面的只留下本来就学过的 */
  const upTo = (id: string) => {
    const end = nodes.findIndex((node) => node.id === id);
    setTicked(new Set(nodes.filter((node, i) => i <= end || was(node.id)).map((node) => node.id)));
  };

  const submit = async () => {
    if (await save.run(async () => changes.size > 0 && (await storeLearned(kid, changes)))) onSaved();
  };

  return (
    <Sheet title={`${kid.name}的${subjectName(subject)}学到哪了`} closeOnBackdrop={changes.size === 0} onClose={onClose}>
      <Field label="现在学到哪了？选一个，它和前面的就都勾上了">
        {(control) => (
          <select {...control} onChange={(event) => upTo(event.currentTarget.value)}>
            <option value="" disabled selected>
              点这里选
            </option>
            {[...books].map(([order, list]) => (
              <optgroup key={order} label={bookName(list[0]!.book)}>
                {list.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
      </Field>
      <p class="pin-hint">也可以一个个勾。不勾也没关系：孩子学会了，可以自己点亮。</p>
      <p class="pin-hint">
        拿不准？
        <Button variant="soft" onClick={onPlacement}>
          先不勾，让孩子做题摸底
        </Button>
      </p>
      {[...books].map(([order, list]) => {
        const ids = list.map((node) => node.id);
        const name = bookName(list[0]!.book);
        const all = ids.every((id) => ticked.has(id));
        return (
          <fieldset class="book-ticks" key={order}>
            <legend>{name}</legend>
            <Button variant="soft" aria-label={`${name}${all ? '全不选' : '全选'}`} onClick={() => set(ids, !all)}>
              {all ? '全不选' : '全选'}
            </Button>
            {byUnit(list).map(([unit, some]) => (
              <Fragment key={unit}>
                {unit && <h4>{unit}</h4>}
                <div>
                  {some.map((node) => (
                    <Checkbox key={node.id} label={node.title} checked={ticked.has(node.id)} onChange={(on) => set([node.id], on)} />
                  ))}
                </div>
              </Fragment>
            ))}
          </fieldset>
        );
      })}
      <div class="sheet-foot">
        {save.error}
        <Button wide disabled={save.busy} onClick={() => void submit()}>
          存好
        </Button>
      </div>
    </Sheet>
  );
}
