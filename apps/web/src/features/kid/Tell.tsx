import { lastReview, type Explanation, type Family, type GraphNode, type Kid } from '@kg/core';
import { Notice } from '../../ui/index.ts';
import { waitingLabel } from '../common/describe.ts';
import { EXPLAIN_IDEAS, explainPrompt } from '../explain/start.ts';

interface Props {
  kid: Kid;
  node: GraphNode;
  family: Family;
  /** 讲过了，还没评价的；先等着，不重复交 */
  waiting: Explanation | undefined;
}

/** 讲：讲什么，上次讲得怎么样 */
export function Tell({ kid, node, family, waiting }: Props) {
  const last = lastReview(family, kid.id, node.id);
  return (
    <section>
      <h3>{explainPrompt(kid, node)}</h3>
      <p class="muted">可以说说：</p>
      <ul class="ideas">
        {EXPLAIN_IDEAS.map((idea) => (
          <li key={idea}>{idea}</li>
        ))}
      </ul>
      {waiting ? (
        <Notice>讲好了，{waitingLabel(waiting.way)}</Notice>
      ) : (
        last && <Notice tone={last.review!.result === 'pass' ? 'good' : 'normal'}>{last.review!.result === 'pass' ? '上次讲明白了！' : '上次还差一点，再讲一次吧'}</Notice>
      )}
    </section>
  );
}
