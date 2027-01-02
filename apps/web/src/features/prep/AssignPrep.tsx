import { bookName, byUnit, hasOpenTask, PREP_MOST, type Family, type Graph, type Kid, type PrepCheck } from '@kg/core';
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Checkbox, Field, Notice, Sheet } from '../../ui/index.ts';
import { checkBefore, prepBooks, prepsOf, storePreps } from '../../usecases/family/prep.ts';
import { kidView } from '../../usecases/family/store.ts';
import { describeReason } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import '../family/family.css';
import './prep.css';

/** 家长布置预习：先挑几个，再看看前面要先会的牢不牢，一起布置 */
export function AssignPrep({ kid, family, graph, onClose }: { kid: Kid; family: Family; graph: Graph; onClose: () => void }) {
  const view = kidView(kid);
  const titleOf = (id: string) => graph.byId.get(id)!.title;
  const preps = prepsOf(kid, family, graph);
  const planned = preps.map(({ node }) => node);
  const room = PREP_MOST - preps.filter(({ doneAt }) => doneAt === null).length;
  const { books, first } = prepBooks(kid, graph);
  const [order, setOrder] = useState(first?.order ?? 0);
  const [picked, setPicked] = useState<readonly string[]>([]);
  /** 第二步：查出来的结果，和其中勾上的 */
  const [checked, setChecked] = useState<(PrepCheck & { also: readonly string[]; fix: readonly string[] }) | null>(null);
  const save = useSave();
  const book = books.find((one) => one.order === order);
  const toggle = (list: readonly string[], id: string, on: boolean) => (on ? [...list, id] : list.filter((one) => one !== id));
  const busy = (id: string) => hasOpenTask(family, kid.id, id, 'quiz');
  /** 按学的先后 */
  const inOrder = (ids: readonly string[]) => graph.nodes.filter(({ id }) => ids.includes(id)).map(({ id }) => id);

  const check = () => {
    const found = checkBefore(kid, graph, inOrder(picked), planned);
    setChecked({ ...found, also: [], fix: found.mend.map(({ id }) => id).filter((id) => !busy(id)) });
  };
  const all = [...picked, ...(checked?.also ?? [])];
  const submit = async () => {
    if (await save.run(() => storePreps(kid.id, inOrder(all), inOrder(checked!.fix).map((id) => graph.byId.get(id)!)))) onClose();
  };

  if (!book) {
    return (
      <Sheet title={`给${kid.name}布置预习`} onClose={onClose}>
        <Notice>没有还没学过的知识点了。新的可以在“内容”里加。</Notice>
      </Sheet>
    );
  }

  if (checked) {
    const { mend, together, also, fix } = checked;
    return (
      <Sheet title={`给${kid.name}布置预习`} closeOnBackdrop={false} onClose={onClose}>
        <div class="plan">
          <h3>要预习的</h3>
          <p>{inOrder(all).map(titleOf).join('、')}</p>
          {together.length > 0 && (
            <>
              <h3>这几个也还没学</h3>
              <p class="muted">它们排在前面，最好一起预习。已经上过课的，先到“孩子”里勾成学过。</p>
              <ul class="pick-today">
                {together.map((id) => (
                  <li key={id}>
                    <Checkbox label={<b>{titleOf(id)}</b>} checked={also.includes(id)} disabled={!also.includes(id) && all.length >= room} onChange={(on) => setChecked({ ...checked, also: toggle(also, id, on) })} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {mend.length > 0 ? (
            <>
              <h3>前面要先会的，这 {mend.length} 个还不牢</h3>
              <p class="muted">勾上的会一起布置做题，先补好它们，预习才跟得上。</p>
              <ul class="pick-today">
                {mend.map(({ id, reasons }) => (
                  <li key={id}>
                    <Checkbox
                      checked={fix.includes(id) || busy(id)}
                      disabled={busy(id)}
                      onChange={(on) => setChecked({ ...checked, fix: toggle(fix, id, on) })}
                      label={
                        <>
                          <b>{titleOf(id)}</b>
                          <small>
                            {bookName(graph.byId.get(id)!.book)}，{reasons.map((reason) => describeReason(reason, titleOf)).join('，')}
                            {busy(id) && '，已经布置了做题'}
                          </small>
                        </>
                      }
                    />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            together.length === 0 && <Notice tone="good">前面要先会的都牢，可以放心预习。</Notice>
          )}
        </div>
        <div class="sheet-foot">
          {save.error}
          <div class="stack">
            <Button wide disabled={save.busy} onClick={() => void submit()}>
              布置 {all.length} 个预习{fix.length > 0 && `，先补 ${fix.length} 个`}
            </Button>
            <Button variant="soft" wide onClick={() => setChecked(null)}>
              返回重新挑
            </Button>
          </div>
        </div>
      </Sheet>
    );
  }

  const nodes = book.nodes.filter(({ id }) => view.star(id).state === 'unlearned');
  return (
    <Sheet title={`给${kid.name}布置预习`} closeOnBackdrop={picked.length === 0} onClose={onClose}>
      <p class="pin-hint">挑接下来一周要上的，3 到 5 个就好。孩子一天预习一个：看讲解、动手、试一两道，写下哪里没看懂，上课带着听。不算对错，也不点亮星星。</p>
      <Field label="哪一册">
        {(control) => (
          <select
            {...control}
            value={String(order)}
            onChange={(event) => {
              setOrder(Number(event.currentTarget.value));
              setPicked([]);
            }}
          >
            {books.map((one) => (
              <option key={one.order} value={String(one.order)}>
                {bookName(one)}
              </option>
            ))}
          </select>
        )}
      </Field>
      {room <= 0 && <Notice>还有 {PREP_MOST} 个没预习。先把它们看完，或者撤回几个，再布置新的。</Notice>}
      <fieldset class="book-ticks">
        <legend>{bookName(book)}还没学的</legend>
        {byUnit(nodes).map(([unit, some]) => (
          <Fragment key={unit}>
            {unit && <h4>{unit}</h4>}
            <div>
              {some.map(({ id, title }) => {
                const already = planned.includes(id);
                return (
                  <Checkbox
                    key={id}
                    label={already ? `${title}（布置过了）` : title}
                    checked={already || picked.includes(id)}
                    disabled={already || (!picked.includes(id) && picked.length >= room)}
                    onChange={(on) => setPicked(toggle(picked, id, on))}
                  />
                );
              })}
            </div>
          </Fragment>
        ))}
      </fieldset>
      <div class="sheet-foot">
        <Button wide disabled={picked.length === 0} onClick={check}>
          {picked.length === 0 ? '先挑一个' : `挑了 ${picked.length} 个，看看前面牢不牢`}
        </Button>
      </div>
    </Sheet>
  );
}
