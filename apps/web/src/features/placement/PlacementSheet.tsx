import {
  ancestors, bookName, bookOrder, foldProgress, lastPlacement, openPlacement, placementBook, placementLimit, placementRoots, placementScope, placementStars, subjectName,
  type Family, type Graph, type GraphNode, type Kid, type Placement, type PlacementAnswer, type Subject,
} from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Card, Checkbox, ConfirmButton, Field, Notice, Sheet, StateIcon } from '../../ui/index.ts';
import {
  beginPlacement, canAsk, continuePlacement, removePlacement, stateOf, stopPlacement, storeResult,
} from '../../usecases/family/placement.ts';
import { kidView } from '../../usecases/family/store.ts';
import { describeWhen } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import { AssignButtons } from '../parent/AssignButtons.tsx';
import './placement.css';

interface Props {
  kid: Kid;
  /** 考哪一科；family 和 graph 只有这一科的 */
  subject: Subject;
  family: Family;
  graph: Graph;
  onClose: () => void;
  /** 打开知识卡片 */
  onOpen: (node: GraphNode) => void;
}

/** 家长看摸底：没布置时选从哪一册考起，布置了看做到哪，做完了看结果 */
export function PlacementSheet(props: Props) {
  const { kid, subject, family, onClose } = props;
  const [again, setAgain] = useState(false);
  const open = openPlacement(family, kid.id);
  const last = lastPlacement(family, kid.id);
  return (
    <Sheet title={`${kid.name} · ${subjectName(subject)}摸底`} onClose={onClose}>
      <div class="placement">
        {open ? <Waiting {...props} placement={open} /> : last && !again ? <Report key={last.id} {...props} placement={last} onAgain={() => setAgain(true)} /> : <Setup {...props} onDone={() => setAgain(false)} />}
      </div>
    </Sheet>
  );
}

function Setup({ kid, subject, family, graph, onDone }: Props & { onDone: () => void }) {
  const [order, setOrder] = useState(() => {
    const book = placementBook(graph, kid.grade, foldProgress(family.events.filter((event) => event.kid === kid.id)));
    return book ? bookOrder(book) : 0;
  });
  const save = useSave();
  const books = new Map(graph.nodes.map((node) => [bookOrder(node.book), node.book]));
  const book = books.get(order);
  if (!book) return <Notice>还没有知识点，先在“内容”里加。</Notice>;

  const scope = placementScope(graph, book);
  const usable = scope.filter(canAsk).length;
  const most = placementLimit(kid.grade);
  return (
    <>
      <p>孩子做几道题，从你选的这一册考起。答不上来，就往前面要先会的知识点找，找出从哪里开始没学牢。</p>
      <Field label="从哪一册考起？选正在学的，或者刚学完的">
        {(control) => (
          <select {...control} value={String(order)} onChange={(event) => setOrder(Number(event.currentTarget.value))}>
            {[...books].map(([value, one]) => (
              <option key={value} value={String(value)}>
                {bookName(one)}
              </option>
            ))}
          </select>
        )}
      </Field>
      {usable === 0 ? (
        <Notice tone="bad" title="这一册还没有能考的题">
          先在“内容”里给知识点加几道题。
        </Notice>
      ) : (
        <Notice>
          这一册和它前面要会的，一共 {scope.length} 个知识点{usable < scope.length && `，其中 ${usable} 个有题能考`}。最多做 {most} 道题，大约 {Math.round(most / 2)} 分钟，中途可以停下，下次接着做。
        </Notice>
      )}
      {save.error}
      <div class="buttons">
        <Button wide disabled={usable === 0 || save.busy} onClick={() => void save.run(() => beginPlacement(kid, book, subject)).then((ok) => ok && onDone())}>
          布置给{kid.name}
        </Button>
      </div>
    </>
  );
}

function Waiting({ kid, placement, onClose }: Props & { placement: Placement }) {
  const save = useSave();
  const count = placement.answers.length;
  return (
    <>
      <Notice tone="good" title={count === 0 ? '布置好了' : `已经做了 ${count} 道，还没做完`}>
        在{kid.name}的首页，点“{count === 0 ? '开始' : '接着做'}”就能做。请让孩子自己答，不会的就点“这个我不会”，结果才准。
      </Notice>
      {save.error}
      <div class="buttons">
        <Button onClick={onClose}>知道了</Button>
        {count > 0 && (
          <Button variant="soft" disabled={save.busy} onClick={() => void save.run(() => stopPlacement(placement.id))}>
            不往下做了，看结果
          </Button>
        )}
        <ConfirmButton
          disabled={save.busy}
          confirm={count > 0 ? '再点一次，答过的也删掉' : '再点一次，撤回'}
          onConfirm={() => void save.run(() => removePlacement(placement.id))}
        >
          撤回
        </ConfirmButton>
      </div>
    </>
  );
}

/** 答的什么，说给家长听 */
const said = ({ given, answer, result, sure }: PlacementAnswer): string =>
  `${result === 'skip' ? '说不会' : `${sure ? '填了' : '选了'} ${given}`}${result === 'right' ? '，对了' : `，正确答案是 ${answer}`}`;

function Report({ kid, subject, family, graph, placement, onOpen, onClose, onAgain }: Props & { placement: Placement; onAgain: () => void }) {
  /** 家长说不算的 */
  const [except, setExcept] = useState<ReadonlySet<string>>(new Set());
  const save = useSave();
  const state = stateOf(graph, placement);
  const view = kidView(kid, subject);
  const progress = foldProgress(family.events.filter((event) => event.kid === kid.id));
  const stars = placementStars(graph, kid, placement, state, view.star, progress, except);
  const brighter = stars.filter((star) => star.level > 0).length;
  const applied = placement.appliedAt !== null;
  const nodes = (ids: Iterable<string>) => {
    const wanted = new Set(ids);
    return graph.nodes.filter((node) => wanted.has(node.id));
  };
  const roots = new Set(placementRoots(graph, state.weak));
  const weak = nodes(state.weak);
  const nameless = [...state.open].filter((id) => !canAsk(graph.byId.get(id)!)).length;

  const item = (node: GraphNode) => {
    // 前面还有没考到的，根源可能更早
    const unsure = nodes(ancestors(graph, node.id)).filter(({ id }) => state.open.has(id)).slice(-3);
    return (
      <Card key={node.id} title={<Button variant="text" onClick={() => onOpen(node)}>{node.title}</Button>}>
        {placement.answers.filter((answer) => answer.node === node.id).map((answer, i) => (
          <p key={i}>
            <span class="asked">{answer.prompt}</span>
            {said(answer)}
          </p>
        ))}
        {unsure.length > 0 && <p>它前面的{unsure.map(({ title }) => `「${title}」`).join('')}还没考到，也留意一下。</p>}
        {!applied && (
          <Checkbox
            label="只是粗心，这个不算"
            checked={except.has(node.id)}
            onChange={(on) => setExcept(new Set(on ? [...except, node.id] : [...except].filter((id) => id !== node.id)))}
          />
        )}
        <AssignButtons kid={kid.id} node={node} family={family} />
      </Card>
    );
  };
  const others = weak.filter(({ id }) => !roots.has(id));
  const names = (ids: ReadonlySet<string>) => {
    const books = new Map<number, GraphNode[]>();
    for (const node of nodes(ids)) books.set(bookOrder(node.book), [...(books.get(bookOrder(node.book)) ?? []), node]);
    return [...books].map(([order, list]) => (
      <p key={order}>
        <b>{bookName(list[0]!.book)}</b>：{list.map(({ title }) => title).join('、')}
      </p>
    ));
  };
  const more = (title: string, ids: ReadonlySet<string>) =>
    ids.size > 0 && (
      <details>
        <summary>
          {title}（{ids.size}）
        </summary>
        {names(ids)}
      </details>
    );

  return (
    <>
      <p class="muted">
        {describeWhen(placement.doneAt!, Date.now())} 做完，从{bookName(placement.book)}考起，答了 {placement.answers.length} 道题。
      </p>
      <ul class="sums" aria-label="结果">
        <li>
          <StateIcon state="lit" />
          <span>
            <b>会的 {state.known.size} 个</b>
          </span>
        </li>
        <li>
          <StateIcon state="ready" />
          <span>
            <b>没学牢的 {state.weak.size} 个</b>
            {state.later.size > 0 && `，要先会它们才能学的还有 ${state.later.size} 个`}
          </span>
        </li>
        {state.open.size > 0 && (
          <li>
            <StateIcon state="unlearned" />
            <span>
              <b>没考到的 {state.open.size} 个</b>
              {nameless > 0 && `，其中 ${nameless} 个没有题`}
            </span>
          </li>
        )}
      </ul>
      {weak.length === 0 ? (
        <Notice tone="good">{state.left > 0 ? '考过的里面没有没学牢的，可以再考一轮，把没考到的也看看。' : '没有找到没学牢的，真不错。'}</Notice>
      ) : (
        <>
          <h3>先从这里补起</h3>
          <div>{weak.filter(({ id }) => roots.has(id)).map(item)}</div>
          {others.length > 0 && (
            <>
              <h3>补好上面的，再看这些</h3>
              <div>{others.map(item)}</div>
            </>
          )}
        </>
      )}
      {more('会的', state.known)}
      {more('要先补好前面才能学的', state.later)}
      {more('没考到的', state.open)}
      <div class="sheet-foot">
        {save.error}
        {applied ? (
          <div class="stack">
            <Notice tone="good">星星已经按这次的结果更新了。</Notice>
            <Button variant="soft" wide onClick={onAgain}>
              再摸一次底
            </Button>
          </div>
        ) : (
          <>
            <p>
              {stars.length === 0
                ? '星图和这次的结果一样，不用改。'
                : `更新后：${[brighter > 0 && `${brighter} 颗点亮`, stars.length > brighter && `${stars.length - brighter} 颗变成待点亮`].filter(Boolean).join('，')}，别的不动。`}
            </p>
            <div class="stack">
              <Button wide disabled={save.busy} onClick={() => void save.run(() => storeResult(placement.id, stars)).then((ok) => ok && stars.length === 0 && onClose())}>
                {stars.length === 0 ? '看好了' : '更新星星'}
              </Button>
              {state.left > 0 && (
                <Button variant="soft" wide disabled={save.busy} onClick={() => void save.run(() => continuePlacement(kid, placement.id))}>
                  先不更新，再考最多 {placementLimit(kid.grade)} 道
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
