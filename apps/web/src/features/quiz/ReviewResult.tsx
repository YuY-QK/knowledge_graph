import { MIXED_LEAST, type Constellation, type Family, type Graph, type Kid, type QuizPart } from '@kg/core';
import { useEffect, useRef } from 'preact/hooks';
import { BigStar, Button, NodeChip } from '../../ui/index.ts';
import { reviewPool } from '../../usecases/family/quiz.ts';
import { kidView } from '../../usecases/family/store.ts';
import { Formed } from '../constellation/Formed.tsx';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  parts: readonly QuizPart[];
  passed: readonly string[];
  formed: readonly Constellation[];
  onRoute: boolean;
  onAgain: () => void;
  /** learn：打开就看讲解 */
  onOpen: (node: string, learn: boolean) => void;
  onClose: () => void;
}

/** 混合复习的结果：哪几颗亮了，哪几颗还要再练 */
export function ReviewResult({ kid, family, graph, parts, passed, formed, onRoute, onAgain, onOpen, onClose }: Props) {
  // 这时已经存好了，读到的是做完以后的星图
  const view = kidView(kid);
  const missed = parts.filter(({ node }) => !passed.includes(node)).map(({ node }) => node);
  // 刚做过没通过的先不催
  const more = reviewPool(kid.id, family, graph, view).filter(({ id }) => !missed.includes(id)).length;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current!.focus(), []);
  const chips = (list: readonly string[], learn: boolean) => (
    <div class="chips">
      {list.map((id) => (
        <NodeChip key={id} state={view.star(id).state} label={graph.byId.get(id)!.title} onClick={() => onOpen(id, learn)} />
      ))}
    </div>
  );
  return (
    <div class="quiz-end">
      {formed.length > 0 ? <Formed list={formed} view={view} /> : passed.length > 0 && <BigStar />}
      <h3 tabIndex={-1} ref={heading}>
        {passed.length === 0 ? '这次还差一点点' : missed.length === 0 ? `${passed.length} 颗星都亮起来了！` : `${passed.length} 颗星亮起来了！`}
      </h3>
      {passed.length > 0 && chips(passed, false)}
      {missed.length > 0 && (
        <>
          <h4>这 {missed.length} 颗还要再练，点一下去看讲解</h4>
          {chips(missed, true)}
        </>
      )}
      <div class="quiz-buttons">
        {!onRoute && more >= MIXED_LEAST && (
          <Button variant="soft" wide onClick={onAgain}>
            还有 {more} 颗该复习，再来一组
          </Button>
        )}
        <Button variant="star" wide onClick={onClose}>
          {onRoute ? '接着走今天的路线' : '回星图看看'}
        </Button>
      </div>
    </div>
  );
}
