import type { Family, Graph, Kid, Prep } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, ConfirmButton, Notice, TaskRow } from '../../ui/index.ts';
import { prepsOf, removePrep, storeClass } from '../../usecases/family/prep.ts';
import type { Dispatch } from '../app/state.ts';
import { useSave } from '../common/useSave.tsx';
import { prepNote } from '../prep/start.ts';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  dispatch: Dispatch;
}

/** 家长看预习：哪几个预习了、哪里没看懂；上完课点“学过了” */
export function Preps({ kid, family, graph, dispatch }: Props) {
  const preps = prepsOf(kid, family, graph);
  /** 刚点了“学过了”的 */
  const [learned, setLearned] = useState<string | null>(null);
  return (
    <>
      <h3>预习{preps.length > 0 && `（${preps.length}）`}</h3>
      {learned !== null && <Notice tone="good">「{learned}」算学过了，也布置了做题，做对就能点亮。</Notice>}
      {preps.length === 0 ? (
        <p class="muted">快上新课时，挑 3 到 5 个知识点让孩子先看看，上课更容易听懂。不算对错，也不点亮星星。</p>
      ) : (
        <div>
          {preps.map((prep) => (
            <Row key={prep.node} prep={prep} title={graph.byId.get(prep.node)!.title} onLearned={setLearned} learn={() => storeClass(kid.id, graph.byId.get(prep.node)!)} />
          ))}
          <p class="muted">上完课点“学过了”，就变成待点亮，同时布置做题。</p>
        </div>
      )}
      <Button variant="soft" wide onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'assignPrep', kid: kid.id } })}>
        布置预习
      </Button>
    </>
  );
}

function Row({ prep, title, learn, onLearned }: { prep: Prep; title: string; learn: () => Promise<unknown>; onLearned: (title: string) => void }) {
  const save = useSave();
  const drop = () => void save.run(() => removePrep(prep.kid, prep.node));
  return (
    <>
      <TaskRow kind="prep" title={title} note={prepNote(prep)} done={false}>
        <div class="row">
          <Button variant="soft" disabled={save.busy} aria-label={`学过了：${title}`} onClick={() => void save.run(learn).then((ok) => ok && onLearned(title))}>
            学过了
          </Button>
          {prep.doneAt === null ? (
            <Button variant="text" disabled={save.busy} aria-label={`撤回预习：${title}`} onClick={drop}>
              撤回
            </Button>
          ) : (
            <ConfirmButton variant="text" disabled={save.busy} aria-label={`撤回预习：${title}`} confirm="再点一次，写的也删掉" onConfirm={drop}>
              撤回
            </ConfirmButton>
          )}
        </div>
      </TaskRow>
      {save.error}
    </>
  );
}
