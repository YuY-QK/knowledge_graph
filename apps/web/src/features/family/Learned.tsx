import { bookOrder, foldProgress, type Family, type Graph, type GraphNode, type Kid } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Checkbox, Sheet } from '../../ui/index.ts';
import { storeLearned } from '../../usecases/family/parent.ts';
import { kidView } from '../../usecases/family/store.ts';
import { bookName } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import './family.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  /** 新添加或刚改过年级：没有记录的知识点，比他年级低的先勾上 */
  guess: boolean;
  onSaved: () => void;
  onClose: () => void;
}

export function Learned({ kid, family, graph, guess, onSaved, onClose }: Props) {
  const events = family.events.filter((event) => event.kid === kid.id);
  const progress = foldProgress(events);
  const nodes = kidView(kid).visible.map((id) => graph.byId.get(id)!);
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

  const submit = async () => {
    if (await save.run(async () => changes.size > 0 && (await storeLearned(kid, changes)))) onSaved();
  };

  return (
    <Sheet title={`${kid.name}学到哪了`} closeOnBackdrop={changes.size === 0} onClose={onClose}>
      <p class="pin-hint">把学过的勾上。没勾的在星图上是虚线圈，等学到了再来勾。</p>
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
            <div>
              {list.map((node) => (
                <Checkbox key={node.id} label={node.title} checked={ticked.has(node.id)} onChange={(on) => set([node.id], on)} />
              ))}
            </div>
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
