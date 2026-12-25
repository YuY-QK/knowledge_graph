import type { Mistake } from '@kg/core';
import { Icon, RichText } from '../../ui/index.ts';
import { splitWrong } from '../../usecases/family/quiz.ts';
import { CAUSE_NAME, describeWhen, SOURCE_NAME } from '../common/describe.ts';

/** 一道错题：题目、我的答案、正确答案，和什么时候、从哪里来 */
export function MistakeText({ mistake }: { mistake: Mistake }) {
  const parts = splitWrong(mistake.text);
  return (
    <div class="mistake">
      <p>
        <RichText text={parts?.question ?? (mistake.text || '（没写是哪道题）')} />
      </p>
      {parts && (
        <p class="answers">
          <span class="mine">
            <Icon name="close" />
            <span>
              我的答案 <b><RichText text={parts.mine} /></b>
            </span>
          </span>
          <span class="right">
            <Icon name="check" />
            <span>
              正确答案 <b><RichText text={parts.answer} /></b>
            </span>
          </span>
        </p>
      )}
      <p class="source">
        {SOURCE_NAME[mistake.source]} · {describeWhen(mistake.at, Date.now())}
        {mistake.cause && ` · ${CAUSE_NAME[mistake.cause]}`}
      </p>
    </div>
  );
}
