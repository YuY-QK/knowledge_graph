import type { Family, GraphNode } from '@kg/core';
import { Icon, Notice } from '../../ui/index.ts';
import { hasQuiz, quizSize } from '../../usecases/family/quiz.ts';

/** 练：做几道、怎样算过 */
export function Practice({ node, family }: { node: GraphNode; family: Family }) {
  if (!hasQuiz(node)) return <Notice>这个知识点还没有题。讲明白了，一样能点亮它。</Notice>;
  const count = quizSize(node, family.rules.quizCount);
  return (
    <section>
      <h3>做 {count} 道题</h3>
      <ul class="points">
        <li>
          <Icon name="star" />
          <span>{family.rules.pass === 'one' && count >= 3 ? '最多错 1 道，星星就亮起来' : '都做对，星星就亮起来'}</span>
        </li>
        <li>
          <Icon name="bulb" />
          <span>做错了会告诉你为什么，有同类的题就马上补一道</span>
        </li>
        <li>
          <Icon name="bookmark" />
          <span>没补上的记在“补”里，以后再来</span>
        </li>
      </ul>
    </section>
  );
}
