import type { GraphNode } from '@kg/core';
import { Figure, Icon, RichText } from '../../ui/index.ts';
import { Drawing } from '../common/Drawing.tsx';

/** 例题写成“题目、答案：…、解释”三段的，答案先收起来，让孩子自己想一想 */
export function readExample(example: string): { question: string; solution: string } {
  const at = example.indexOf('\n答案：');
  return at < 0 ? { question: example, solution: '' } : { question: example.slice(0, at), solution: example.slice(at + 1) };
}

/** 学：是什么、一道例题、学会了能做什么 */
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
