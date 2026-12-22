import { bookOrder, type Family, type Graph, type Kid, type KidView, type Mistake, type MistakeSource } from '@kg/core';
import { tidyFractions } from '@kg/templates';
import { useState } from 'preact/hooks';
import { Button, Card, ConfirmButton, Field, OptionGroup, RichText, Tag } from '../../ui/index.ts';
import { dropMistake, markFixed, noteMistake } from '../../usecases/family/parent.ts';
import type { Dispatch } from '../app/state.ts';
import { describeTime, SOURCE_NAME } from '../common/describe.ts';
import { NodeSelect } from '../common/NodeSelect.tsx';
import { useDraft } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';
import { Roots } from '../kid/Roots.tsx';
import { AssignButton } from './AssignButton.tsx';

const PAGE = 20;

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  /** 从知识卡片过来的：先选好这个知识点 */
  about: string | null;
  dispatch: Dispatch;
}

/** 家长 · 错题：记一笔，看可能的根源，订正 */
export function Mistakes({ kid, family, graph, view, about, dispatch }: Props) {
  const [shown, setShown] = useState(PAGE);
  /** 正在看哪条的根源 */
  const [rootsOf, setRootsOf] = useState<string | null>(null);
  /** 刚记下的那条，马上显示根源 */
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const mine = family.mistakes.filter((one) => one.kid === kid.id);
  // 没订正的在前，新的在前
  const list = mine.sort((a, b) => Number(a.fixedAt !== null) - Number(b.fixedAt !== null) || b.at - a.at);
  const open = mine.filter((one) => one.fixedAt === null).length;
  const roots = (node: string) => (
    <Roots
      node={node}
      graph={graph}
      view={view}
      onOpen={(id) => dispatch({ type: 'openNode', node: id, book: bookOrder(graph.byId.get(id)!.book) })}
      actions={(id) => <AssignButton kid={kid.id} node={graph.byId.get(id)!} family={family} kind="quiz" />}
    />
  );

  return (
    <>
      <AddMistake key={about} kid={kid} graph={graph} view={view} about={about} onAdded={setJustAdded} />
      {justAdded !== null && graph.byId.has(justAdded) && (
        <section class="just-added" aria-label="可能的根源">
          <h3>记下了。「{graph.byId.get(justAdded)!.title}」可能的根源</h3>
          {roots(justAdded)}
        </section>
      )}
      <h3>没订正的错题（{open}）</h3>
      {list.length === 0 && <p class="muted">还没有错题。孩子做错的题会自动记在这里。</p>}
      <div>
        {list.slice(0, shown).map((mistake) => (
          <Row key={mistake.id} mistake={mistake} graph={graph} dispatch={dispatch} rooted={rootsOf === mistake.id} onRoots={() => setRootsOf(rootsOf === mistake.id ? null : mistake.id)}>
            {rootsOf === mistake.id && graph.byId.has(mistake.node) && roots(mistake.node)}
          </Row>
        ))}
      </div>
      {list.length > shown && (
        <Button variant="soft" wide onClick={() => setShown(shown + PAGE)}>
          再看 {Math.min(PAGE, list.length - shown)} 条
        </Button>
      )}
    </>
  );
}

interface RowProps {
  mistake: Mistake;
  graph: Graph;
  dispatch: Dispatch;
  rooted: boolean;
  onRoots: () => void;
  children: preact.ComponentChildren;
}

function Row({ mistake, graph, dispatch, rooted, onRoots, children }: RowProps) {
  const save = useSave();
  const node = graph.byId.get(mistake.node);
  const title = node?.title ?? '（已经删掉的知识点）';
  const fixed = mistake.fixedAt !== null;
  return (
    <Card
      title={
        node && !node.hidden ? (
          <Button variant="text" onClick={() => dispatch({ type: 'openNode', node: node.id, book: bookOrder(node.book) })}>
            {title}
          </Button>
        ) : (
          title
        )
      }
    >
      <p>
        {fixed && <Tag tone="off">已订正</Tag>} {SOURCE_NAME[mistake.source]} · {describeTime(mistake.at)}
      </p>
      {mistake.text && (
        <div class="told">
          <RichText text={mistake.text} />
        </div>
      )}
      <div class="row">
        {!fixed && (
          <Button variant="soft" disabled={save.busy} aria-label={`已订正：${title}`} onClick={() => void save.run(() => markFixed(mistake))}>
            已订正
          </Button>
        )}
        {node && !node.hidden && (
          <Button variant="soft" aria-expanded={rooted} aria-label={`找根源：${title}`} onClick={onRoots}>
            {rooted ? '收起根源' : '找根源'}
          </Button>
        )}
        <ConfirmButton aria-label={`删除：${title}`} confirm="再点一次就删除" disabled={save.busy} onConfirm={() => void save.run(() => dropMistake(mistake))}>
          删除
        </ConfirmButton>
      </div>
      {save.error}
      {children}
    </Card>
  );
}

interface AddProps {
  kid: Kid;
  graph: Graph;
  view: KidView;
  about: string | null;
  onAdded: (node: string) => void;
}

function AddMistake({ kid, graph, view, about, onAdded }: AddProps) {
  const [open, setOpen] = useState(about !== null);
  const draft = useDraft<{ node: string; source: MistakeSource; text: string }>(`mistake/${kid.id}/${about ?? ''}`, () => ({
    node: about ?? '', source: 'homework', text: '',
  }));
  const [tried, setTried] = useState(false);
  const save = useSave();
  const { value } = draft;
  const change = (part: Partial<typeof value>) => draft.set({ ...value, ...part });
  // 只列学过的；从卡片来的那个就算没学也列上
  const nodes = graph.nodes.filter((node) => node.id === about || view.star(node.id).state !== 'unlearned');

  if (!open && !draft.restored) {
    return (
      <Button wide onClick={() => setOpen(true)}>
        记一道错题
      </Button>
    );
  }
  const submit = async (event: Event) => {
    event.preventDefault();
    setTried(true);
    if (!value.node) return;
    if (await save.run(() => noteMistake({ kid: kid.id, ...value, text: tidyFractions(value.text) }))) {
      onAdded(value.node);
      draft.set({ ...value, text: '' });
      draft.forget();
      setTried(false);
    }
  };
  return (
    <form class="add-mistake" onSubmit={submit}>
      <h3>记一道错题</h3>
      <NodeSelect label="哪个知识点（学过的）" nodes={nodes} value={value.node} onChange={(node) => change({ node })} error={tried && !value.node ? '选一个知识点' : undefined} />
      <OptionGroup
        label="哪里来的"
        value={value.source}
        onChange={(source) => change({ source })}
        options={(['homework', 'exam', 'note'] as const).map((source) => ({ value: source, label: SOURCE_NAME[source] }))}
      />
      <Field label="错成了什么（可以不写）">
        {(control) => <textarea {...control} rows={2} value={value.text} onInput={(event) => change({ text: event.currentTarget.value })} />}
      </Field>
      {save.error}
      <Button type="submit" wide disabled={save.busy}>
        记下来
      </Button>
    </form>
  );
}
