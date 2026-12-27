import type { Explanation, ExplainResult, Family, Graph } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Card, Notice, RichText, Tag } from '../../ui/index.ts';
import { removeExplain, reviewExplain, waitingFor } from '../../usecases/family/explain.ts';
import type { Dispatch } from '../app/state.ts';
import { describeWhen } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import { Sample } from '../explain/Hints.tsx';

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
  /** 标了讲对还是讲错的；没标的是没讲到 */
  const [marks, setMarks] = useState<ReadonlyMap<string, 'right' | 'wrong'>>(new Map());
  const save = useSave();
  const talk = one.way === 'talk';
  // 家长自己写的要点可能有两条一样的
  const points = [...new Set(node.keyPoints)];

  /** 再点一次就去掉 */
  const mark = (point: string, value: 'right' | 'wrong') => {
    const next = new Map(marks);
    if (next.get(point) === value) next.delete(point);
    else next.set(point, value);
    setMarks(next);
  };
  const review = async (result: ExplainResult, fluent = false) => {
    const checks = points.map((text) => ({ text, ok: marks.get(text) === 'right', ...(marks.get(text) === 'wrong' && { wrong: true as const }) }));
    if (await save.run(() => reviewExplain(one.id, { result, fluent, checks }))) onDone(result);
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
          ? `每一点${talk ? '讲' : '写'}得对不对，点一下；没${talk ? '讲' : '写'}到的不用点。选“再练练”时，没${talk ? '讲' : '写'}到的也会告诉孩子。`
          : '这个知识点还没写要点，凭感觉判断就好。'}
      </p>
      {points.map((point) => (
        <div class="point" key={point}>
          <RichText text={point} />
          <div class="opts" role="group" aria-label={`讲得对不对：${point}`}>
            <button type="button" aria-pressed={marks.get(point) === 'right'} onClick={() => mark(point, 'right')}>
              对
            </button>
            <button type="button" class="wrong" aria-pressed={marks.get(point) === 'wrong'} onClick={() => mark(point, 'wrong')}>
              错
            </button>
          </div>
        </div>
      ))}
      <Sample node={node} label="参考讲解" />
      <div class="stack">
        <Button variant="star" wide disabled={save.busy} aria-label={`讲得很熟练，点亮：${node.title}`} onClick={() => void review('pass', true)}>
          讲得很熟练，点亮
        </Button>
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
