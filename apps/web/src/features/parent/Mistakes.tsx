import { bookOrder, causeCounts, type Family, type Graph, type GraphNode, type Kid, type KidView, type Mistake, type MistakeCause, type MistakeSource } from '@kg/core';
import { tidyFractions } from '@kg/templates';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Card, Field, Icon, Notice, OptionGroup, RichText, Tag } from '../../ui/index.ts';
import { markFixed, removeMistake, storeCause, storeMistake } from '../../usecases/family/parent.ts';
import type { Dispatch } from '../app/state.ts';
import { CausePick } from '../common/CausePick.tsx';
import { bookName, CAUSE_NAME, describeWhen, SOURCE_NAME } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import { Roots } from '../kid/Roots.tsx';
import { AssignButtons } from './AssignButtons.tsx';

/** 一次列出几条 */
const PAGE = 20;
const MAX_TEXT = 500;
/** 错因看最近多少天 */
const CAUSE_DAYS = 30;

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  /** 从知识卡片过来时先选好的知识点 */
  preset: string | null;
  dispatch: Dispatch;
}

/** 错题页：记一笔，和全部错题 */
export function Mistakes({ kid, family, graph, view, preset, dispatch }: Props) {
  const [limit, setLimit] = useState(PAGE);
  const list = family.mistakes
    .filter((one) => one.kid === kid.id && graph.byId.get(one.node)?.hidden === false)
    // 没订正的在前，新的在前
    .sort((a, b) => Number(a.fixedAt !== null) - Number(b.fixedAt !== null) || b.at - a.at);
  const open = list.filter((one) => one.fixedAt === null).length;

  return (
    <>
      <h3>记一笔错题</h3>
      <Record kid={kid} family={family} graph={graph} view={view} preset={preset} dispatch={dispatch} />
      <h3>错题记录{open > 0 && `（${open} 道没订正）`}</h3>
      {list.length === 0 ? (
        <p class="muted">还没有错题。孩子在这里做错的题，会自动记下来。</p>
      ) : (
        <>
          <Causes list={list} kid={kid.id} />
          <Button variant="soft" wide onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'print', kid: kid.id } })}>
            <Icon name="print" />
            打印错题
          </Button>
          <div>
            {list.slice(0, limit).map((one) => (
              <Item key={one.id} one={one} node={graph.byId.get(one.node)!} dispatch={dispatch} />
            ))}
          </div>
          {list.length > limit && (
            <Button variant="soft" wide onClick={() => setLimit(limit + PAGE)}>
              再看 {Math.min(PAGE, list.length - limit)} 条
            </Button>
          )}
        </>
      )}
    </>
  );
}

/** 最近做错的题里，不会的多还是粗心的多 */
function Causes({ list, kid }: { list: readonly Mistake[]; kid: string }) {
  const { none, ...marked } = causeCounts(list, kid, Date.now() - CAUSE_DAYS * 86_400_000);
  const total = marked.lost + marked.slip + marked.misread;
  if (total === 0) return null;
  const parts = (['lost', 'slip', 'misread'] as const).filter((cause) => marked[cause] > 0).map((cause) => `${CAUSE_NAME[cause]} ${marked[cause]} 道`);
  return (
    <p class="causes">
      最近 {CAUSE_DAYS} 天做错 {total + none} 道：{[...parts, ...(none > 0 ? [`没标 ${none} 道`] : [])].join('，')}。
    </p>
  );
}

type Source = Exclude<MistakeSource, 'quiz'>;
const SOURCES = (['homework', 'exam', 'note'] as const).map((value) => ({ value, label: SOURCE_NAME[value] }));

function Record({ kid, family, graph, view, preset, dispatch }: Props) {
  const learned = view.visible.map((id) => graph.byId.get(id)!).filter((node) => view.star(node.id).state !== 'unlearned');
  const [node, setNode] = useState(learned.some(({ id }) => id === preset) ? preset! : '');
  const [source, setSource] = useState<Source>('homework');
  const [text, setText] = useState('');
  const [cause, setCause] = useState<MistakeCause | null>(null);
  const [missing, setMissing] = useState(false);
  /** 刚记下的知识点，换成显示它的根源 */
  const [saved, setSaved] = useState<string | null>(null);
  const save = useSave();
  const select = useRef<HTMLSelectElement>(null);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (saved === null) return;
    // 比屏幕高时，浏览器自己滚会滚过头，看不到“记下来了”
    result.current?.focus({ preventScroll: true });
    result.current?.scrollIntoView({ block: 'start' });
  }, [saved]);

  const findLearned = () => dispatch({ type: 'openOverlay', overlay: { type: 'learned', kid: kid.id, guess: false } });

  if (saved !== null) {
    const it = graph.byId.get(saved)!;
    return (
      <div class="recorded" tabIndex={-1} ref={result}>
        <Notice tone="good">记下来了：{it.title}</Notice>
        <h4>可能的根源，先从这里补</h4>
        <Roots
          node={it.id}
          graph={graph}
          view={view}
          onOpen={(id) => dispatch({ type: 'openNode', node: id })}
          actions={(id) => <AssignButtons kid={kid.id} node={graph.byId.get(id)!} family={family} />}
        />
        <h4>再练练「{it.title}」</h4>
        <AssignButtons kid={kid.id} node={it} family={family} />
        <Button wide onClick={() => setSaved(null)}>
          再记一笔
        </Button>
      </div>
    );
  }

  if (learned.length === 0) {
    return (
      <>
        <p class="muted">还没有学过的知识点。先选一下{kid.name}学到哪了，再来记错题。</p>
        <Button variant="soft" onClick={findLearned}>
          去选学到哪了
        </Button>
      </>
    );
  }

  // 高年级的在前：最近学的最常用
  const books = new Map<number, GraphNode[]>();
  for (const one of [...learned].sort((a, b) => bookOrder(b.book) - bookOrder(a.book))) {
    books.set(bookOrder(one.book), [...(books.get(bookOrder(one.book)) ?? []), one]);
  }

  const submit = async () => {
    setMissing(node === '');
    if (node === '') return select.current?.focus();
    if (!(await save.run(() => storeMistake({ kid: kid.id, node, source, text: tidyFractions(text), cause })))) return;
    setSaved(node);
    setNode('');
    setText('');
    setCause(null);
  };

  return (
    <div class="record">
      <Field label="哪个知识点" {...(missing && { error: '先选一个知识点' })}>
        {(control) => (
          <select
            {...control}
            ref={select}
            value={node}
            onChange={(event) => {
              setNode(event.currentTarget.value);
              setMissing(false);
            }}
          >
            <option value="" disabled>
              点这里选
            </option>
            {[...books].map(([order, nodes]) => (
              <optgroup key={order} label={bookName(nodes[0]!.book)}>
                {nodes.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
      </Field>
      <Button variant="text" onClick={findLearned}>
        没找到？这里只列学过的，去改学到哪了
      </Button>
      <p class="label">从哪里来</p>
      <OptionGroup label="从哪里来" value={source} onChange={setSource} options={SOURCES} />
      <p class="label">是怎么错的（可以不选）</p>
      <CausePick label="是怎么错的" value={cause} onChange={setCause} />
      <Field label="错成了什么（可以不写）">
        {(control) => (
          <textarea
            {...control}
            rows={2}
            maxLength={MAX_TEXT}
            placeholder={kid.grade <= 2 ? '比如：13 − 5 写成了 9' : '比如：5/6 + 1/4 写成了 6/10'}
            value={text}
            onInput={(event) => setText(event.currentTarget.value)}
          />
        )}
      </Field>
      {save.error}
      <Button wide disabled={save.busy} onClick={() => void submit()}>
        记下来，找根源
      </Button>
    </div>
  );
}

function Item({ one, node, dispatch }: { one: Mistake; node: GraphNode; dispatch: Dispatch }) {
  const [asking, setAsking] = useState(false);
  /** 正在标错因 */
  const [marking, setMarking] = useState(false);
  const save = useSave();
  const fixed = one.fixedAt !== null;
  const show = () => dispatch({ type: 'openNode', node: node.id, book: bookOrder(node.book) });
  return (
    <Card
      title={
        <Button variant="text" onClick={show}>
          {node.title}
        </Button>
      }
    >
      <p>
        <Tag tone={fixed ? 'off' : 'quiz'}>{SOURCE_NAME[one.source]}</Tag> {describeWhen(one.at, Date.now())}
        {one.cause && ` · ${CAUSE_NAME[one.cause]}`}
      </p>
      {one.text && (
        <p class="said">
          <RichText text={one.text} />
        </p>
      )}
      {marking && (
        <CausePick
          label={`是怎么错的：${node.title}`}
          value={one.cause}
          onChange={(cause) => void save.run(() => storeCause(one.id, cause)).then((ok) => ok && setMarking(false))}
        />
      )}
      {asking ? (
        <div class="row">
          <Button variant="danger" disabled={save.busy} onClick={() => void save.run(() => removeMistake(one.id))}>
            删掉这条
          </Button>
          <Button variant="soft" onClick={() => setAsking(false)}>
            不删
          </Button>
        </div>
      ) : (
        <div class="row">
          {fixed ? (
            <span class="ok">✓ 已订正</span>
          ) : (
            <>
              <Button variant="soft" disabled={save.busy} aria-label={`已订正：${node.title}`} onClick={() => void save.run(() => markFixed(one.id))}>
                已订正
              </Button>
              <Button
                variant="soft"
                aria-label={`找根源：${node.title}`}
                onClick={() => {
                  show();
                  dispatch({ type: 'toggleRoots', node: node.id });
                }}
              >
                找根源
              </Button>
            </>
          )}
          <Button variant="text" aria-expanded={marking} aria-label={`${one.cause ? '改错因' : '标错因'}：${node.title}`} onClick={() => setMarking(!marking)}>
            {one.cause ? '改错因' : '标错因'}
          </Button>
          <Button variant="text" aria-label={`删除：${node.title}`} onClick={() => setAsking(true)}>
            删除
          </Button>
        </div>
      )}
      {save.error}
    </Card>
  );
}
