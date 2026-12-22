import type { Graph, GraphNode, Kid, PassRule } from '@kg/core';
import { useEffect, useRef } from 'preact/hooks';
import { Button, StateIcon } from '../../ui/index.ts';
import { kidView } from '../../usecases/family/store.ts';
import { Roots } from '../kid/Roots.tsx';

interface Props {
  kid: Kid;
  rule: PassRule;
  graph: Graph;
  node: GraphNode;
  total: number;
  right: number;
  passed: boolean;
  onAgain: () => void;
  onOpen: (node: string) => void;
  onClose: () => void;
}

export function Result({ kid, rule, graph, node, total, right, passed, onAgain, onOpen, onClose }: Props) {
  // 这时已经存好了，读到的是做完以后的星图
  const view = kidView(kid);
  const star = view.star(node.id);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current!.focus(), []);

  return (
    <div class="quiz-end">
      {passed && <StateIcon state="lit" />}
      <h3 tabIndex={-1} ref={heading}>
        {passed ? `「${node.title}」亮起来了！` : `答对了 ${right} 道`}
      </h3>
      {passed ? (
        <p>
          {right === total ? `${total} 道全对。` : `答对了 ${right} 道，做错的 ${total - right} 道已经记下来，回头再订正。`}
          {star.state === 'lit' && `大约能亮 ${star.daysLeft} 天。`}
        </p>
      ) : (
        <>
          <p>
            做错的 {total - right} 道题已经记下来了。{rule === 'one' && total >= 3 ? '最多错 1 道' : '全对'}才能点亮，再来一次吧。
          </p>
          <h4>可以先去复习</h4>
          <Roots node={node.id} graph={graph} view={view} onOpen={onOpen} />
        </>
      )}
      <div class="quiz-buttons">
        {!passed && (
          <Button variant="soft" onClick={onAgain}>
            再做一次
          </Button>
        )}
        <Button onClick={onClose}>完成</Button>
      </div>
    </div>
  );
}
