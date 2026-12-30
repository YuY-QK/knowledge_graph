import { PITFALL, readExample, type GraphNode } from '@kg/core';
import { Figure, Icon, RichText } from '../../ui/index.ts';
import { Drawing } from '../common/Drawing.tsx';
import { Chinese } from './Chinese.tsx';
import { English } from './English.tsx';

/** 学：是什么、知识讲解、一道例题、学会了能做什么 */
export function Learn({ node }: { node: GraphNode }) {
  const { question, solution } = readExample(node.example);
  return (
    <>
      {node.summary && (
        <p class="summary">
          <RichText text={node.summary} />
        </p>
      )}
      {node.visual && <Figure spec={node.visual} />}
      <English node={node} />
      <Chinese node={node} />
      {node.lesson && node.lesson.length > 0 && (
        <section class="lesson">
          <h3>知识讲解</h3>
          <dl>
            {node.lesson.map(({ title, text }) => (
              <div key={title} class={title === PITFALL ? 'pitfall' : undefined}>
                <dt>{title}</dt>
                <dd>
                  <RichText text={text} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {question && (
        <section class="example">
          <h3>例题</h3>
          <p>
            <RichText text={question} />
          </p>
          {node.exampleFigure && <Drawing id={node.exampleFigure} />}
          {solution && (
            <details key={node.id}>
              <summary>想好了，看答案</summary>
              <p>
                <RichText text={solution} />
              </p>
            </details>
          )}
        </section>
      )}
      {node.keyPoints.length > 0 && (
        <section>
          <h3>学会了，就能做到</h3>
          <ul class="points">
            {node.keyPoints.map((point) => (
              <li key={point}>
                <Icon name="star" />
                <span>
                  <RichText text={point} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
