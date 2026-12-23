import type { Question } from '@kg/core';
import { Figure, RichText } from '../../ui/index.ts';

/** 给家长看的题目：带答案和错误选项 */
export function Samples({ questions }: { questions: readonly Question[] }) {
  return (
    <ol class="samples">
      {questions.map((question, i) => (
        <li key={i}>
          <p>
            <RichText text={question.prompt} />
          </p>
          {question.visual && <Figure spec={question.visual} />}
          <ul>
            {question.fill && <li>孩子自己填：</li>}
            {[...question.options].filter((option) => option.correct || !question.fill).sort((a, b) => Number(b.correct) - Number(a.correct)).map((option, n) => (
              <li key={n} class={option.correct ? 'right' : ''}>
                {option.correct ? '✓ ' : '✗ '}
                <RichText text={option.value} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
