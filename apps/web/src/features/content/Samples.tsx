import type { Question } from '@kg/core';
import { Figure, RichText } from '../../ui/index.ts';
import { Drawing } from '../common/Drawing.tsx';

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
          {question.figure && <Drawing id={question.figure} />}
          <ul>
            {question.fill && <li>孩子自己填：</li>}
            {[...question.options].filter((option) => option.correct || !question.fill).sort((a, b) => Number(b.correct) - Number(a.correct)).map((option, n) => (
              <li key={n} class={option.correct ? 'right' : ''}>
                {option.correct ? '✓ ' : '✗ '}
                <RichText text={option.value} />
                {option.figure && <Drawing id={option.figure} label={option.value} />}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
