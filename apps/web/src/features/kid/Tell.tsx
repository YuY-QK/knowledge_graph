import { lastReview, pointsToFix, tellingLevel, type TellingLevel, type Explanation, type Family, type GraphNode, type Kid } from '@kg/core';
import { Notice, RichText } from '../../ui/index.ts';
import { waitingLabel } from '../common/describe.ts';
import { Keywords, Sample } from '../explain/Hints.tsx';
import { explainIdeas, explainPrompt } from '../explain/start.ts';

interface Props {
  kid: Kid;
  node: GraphNode;
  family: Family;
  /** 讲过了，还没评价的；先等着，不重复交 */
  waiting: Explanation | undefined;
}

const LAST: Record<TellingLevel, string> = { fluent: '上次讲得很熟练！', basic: '上次讲明白了！', weak: '上次还差一点，再讲一次吧' };

/** 讲：讲什么，上次讲得怎么样，可以说说什么，几个关键词；讲过了才能看参考讲解 */
export function Tell({ kid, node, family, waiting }: Props) {
  const last = lastReview(family, kid.id, node.id)?.review;
  const points = last ? pointsToFix(last) : [];
  return (
    <section>
      <h3>{explainPrompt(kid, node)}</h3>
      {waiting ? (
        <Notice>讲好了，{waitingLabel(waiting.way)}</Notice>
      ) : (
        last && (
          <Notice tone={last.result === 'pass' ? 'good' : 'normal'} title={LAST[tellingLevel(last)]}>
            {points.map(({ text, wrong }) => (
              <p key={text}>
                {wrong ? '讲错了' : '没讲到'}：<RichText text={text} />
              </p>
            ))}
          </Notice>
        )
      )}
      {(waiting || last) && <Sample node={node} label={waiting?.way === 'talk' ? '讲完了，看看参考讲解' : '看看参考讲解'} points />}
      <p class="muted">可以说说：</p>
      <ul class="ideas">
        {explainIdeas(node).map((idea) => (
          <li key={idea}>{idea}</li>
        ))}
      </ul>
      <Keywords node={node} />
    </section>
  );
}
