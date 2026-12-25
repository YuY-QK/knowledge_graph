import { linkProblem, type Family, type Graph, type GraphNode, type LinkInput } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Field, Notice, OptionGroup, Sheet } from '../../ui/index.ts';
import { addNote, connect } from '../../usecases/family/parent.ts';
import { NodeSelect } from '../common/NodeSelect.tsx';
import { Restored, useDraft, useLeave } from '../common/useDraft.tsx';
import { useSave } from '../common/useSave.tsx';

type Relation = 'before' | 'after' | 'similar' | 'uses' | 'other';

/** 连线：选另一个知识点和它们的关系 */
export function ConnectSheet({ node, family, graph, onClose }: { node: GraphNode; family: Family; graph: Graph; onClose: () => void }) {
  const [other, setOther] = useState('');
  const [relation, setRelation] = useState<Relation>('similar');
  const [text, setText] = useState('');
  const save = useSave();
  const link: LinkInput = {
    ...(relation === 'before' ? { from: node.id, to: other } : { from: other, to: node.id }),
    kind: relation === 'after' ? 'before' : relation,
    text,
  };
  const problem = other ? linkProblem(graph, family, link) : null;
  const plain = relation !== 'before' && relation !== 'after';
  const title = graph.byId.get(other)?.title ?? '它';
  return (
    <Sheet title={`连线 · ${node.title}`} closeOnBackdrop={!other && !text} onClose={onClose}>
      <form
        class="edit"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!other || problem) return;
          if (await save.run(() => connect(link))) onClose();
        }}
      >
        <NodeSelect label="和哪个知识点连" nodes={graph.nodes.filter((one) => one.id !== node.id)} value={other} onChange={setOther} />
        <p class="label">是什么关系</p>
        <OptionGroup
          label="是什么关系"
          value={relation}
          onChange={setRelation}
          options={[
            { value: 'similar', label: '容易弄混' },
            { value: 'uses', label: '用得上' },
            { value: 'other', label: '有别的关系' },
            { value: 'after', label: `先会${title}，才能学这个` },
            { value: 'before', label: `先会这个，才能学${title}` },
          ]}
        />
        <p class="muted">{plain ? '只在星图上画一条虚线，不影响找根源。' : '会改前置关系，找根源时会顺着它往回找。'}</p>
        {plain && (
          <Field label="说明（可以不写）">
            {(control) => <input {...control} type="text" autocomplete="off" value={text} onInput={(event) => setText(event.currentTarget.value)} />}
          </Field>
        )}
        {problem && <Notice tone="bad">{problem}</Notice>}
        {save.error}
        <Button type="submit" wide disabled={!other || problem !== null || save.busy}>
          连上
        </Button>
      </form>
    </Sheet>
  );
}

/** 加补充：所有孩子都能看到 */
export function NoteSheet({ node, onClose }: { node: GraphNode; onClose: () => void }) {
  const draft = useDraft(`note/${node.id}`, () => '');
  const save = useSave();
  const leave = () => {
    draft.forget();
    onClose();
  };
  const leaving = useLeave(draft.dirty, leave);
  return (
    <Sheet title={`加补充 · ${node.title}`} closeOnBackdrop={!draft.dirty} onClose={leaving.request}>
      <form
        class="edit"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await save.run(() => addNote(node.id, draft.value))) leave();
        }}
      >
        {draft.restored && <Restored />}
        <Field label="补充的内容，所有孩子都能看到。https 开头的网址可以点开">
          {(control) => <textarea {...control} rows={5} value={draft.value} onInput={(event) => draft.set(event.currentTarget.value)} />}
        </Field>
        {save.error}
        {leaving.question}
        <Button type="submit" wide disabled={!draft.value.trim() || save.busy}>
          存好
        </Button>
      </form>
    </Sheet>
  );
}
