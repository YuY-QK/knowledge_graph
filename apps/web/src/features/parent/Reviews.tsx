import type { Explanation, ExplainResult, Family, Graph } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Card, Checkbox, Notice, RichText, Tag } from '../../ui/index.ts';
import { removeExplain, reviewExplain, waitingFor } from '../../usecases/family/explain.ts';
import type { Dispatch } from '../app/state.ts';
import { describeWhen } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';

interface Props {
  kid: string;
  family: Family;
  graph: Graph;
  dispatch: Dispatch;
}

/** 等你评价的讲解。没有时整块不显示 */
export function Reviews({ kid, family, graph, dispatch }: Props) {
  const [done, setDone] = useState<string | null>(null);
  const waiting = waitingFor(family, graph, kid);
  if (waiting.length === 0 && done === null) return null;

  const onDone = (one: Explanation, result: ExplainResult | 'removed') => {
    const title = `「${graph.byId.get(one.node)!.title}」`;
    setDone({ pass: `${title}点亮了`, again: `${title}重新布置了，孩子的首页能看到`, removed: `${title}的讲解删掉了` }[result]);
    if (result === 'pass') dispatch({ type: 'justLit', node: one.node });
  };

  return (
    <>
      <h3>{waiting.length > 0 ? `等你评价的讲解（${waiting.length}）` : '讲解都评价完了'}</h3>
      {done !== null && <Notice tone="good">{done}</Notice>}
      <div class="reviews">
        {waiting.map((one) => (
          <Review key={one.id} one={one} graph={graph} dispatch={dispatch} onDone={(result) => onDone(one, result)} />
        ))}
      </div>
    </>
  );
}

interface ReviewProps {
  one: Explanation;
  graph: Graph;
  dispatch: Dispatch;
  onDone: (result: ExplainResult | 'removed') => void;
}

function Review({ one, graph, dispatch, onDone }: ReviewProps) {
  const node = graph.byId.get(one.node)!;
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const save = useSave();
  const talk = one.way === 'talk';
  // 家长自己写的要点可能有两条一样的
  const points = [...new Set(node.keyPoints)];

  const tick = (point: string, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(point);
    else next.delete(point);
    setTicked(next);
  };
  const review = async (result: ExplainResult) => {
    const checks = points.map((text) => ({ text, ok: ticked.has(text) }));
    if (await save.run(() => reviewExplain(one.id, { result, checks }))) onDone(result);
  };
  const remove = async () => {
    if (await save.run(() => removeExplain(one.id))) onDone('removed');
  };

  return (
    <Card
      title={
        <Button variant="text" onClick={() => dispatch({ type: 'openNode', node: node.id })}>
          {node.title}
        </Button>
      }
    >
      <p>
        <Tag tone="explain">{talk ? '当面讲' : '写下来的'}</Tag> {describeWhen(one.at, Date.now())}
      </p>
      {!talk && <blockquote>{one.text}</blockquote>}
      <p>
        {talk ? '请孩子现在讲给你听。' : ''}
        {points.length > 0
          ? `${talk ? '讲' : '写'}到了哪几点，就勾上，不用全勾。选“再练练”时，没勾的会告诉孩子。`
          : '这个知识点还没写要点，凭感觉判断就好。'}
      </p>
      {points.map((point) => (
        <Checkbox key={point} label={<RichText text={point} />} checked={ticked.has(point)} onChange={(on) => tick(point, on)} />
      ))}
      <div class="stack">
        <Button variant="star" wide disabled={save.busy} aria-label={`讲明白了，点亮：${node.title}`} onClick={() => void review('pass')}>
          讲明白了，点亮
        </Button>
        <Button variant="soft" wide disabled={save.busy} aria-label={`再练练，重新布置：${node.title}`} onClick={() => void review('again')}>
          再练练，重新布置
        </Button>
        <Button variant="text" disabled={save.busy} aria-label={`孩子点错了，删掉：${node.title}`} onClick={() => void remove()}>
          孩子点错了，删掉
        </Button>
      </div>
      {save.error}
    </Card>
  );
}
