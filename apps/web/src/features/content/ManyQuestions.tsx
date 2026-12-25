import type { GraphNode } from '@kg/core';
import { useCallback } from 'preact/hooks';
import { checkQuestions, type QuestionRow } from '../../usecases/content/entry.ts';
import { ManyForm } from './ManyForm.tsx';

/** 给一个知识点一次写很多道题 */
export function ManyQuestions({ node, onDone }: { node: GraphNode; onDone: () => void }) {
  const check = useCallback((rows: QuestionRow[]) => checkQuestions(node.title, rows), [node.title]);
  return (
    <>
      <h3>一次写很多道</h3>
      <ManyForm
        draftKey={`many-questions/${node.id}`}
        label="题目"
        unit="道题"
        columns={[
          { key: 'prompt', label: '题目', width: 3 },
          { key: 'answer', label: '正确答案' },
          { key: 'wrong1', label: '错误答案 1' },
          { key: 'wrong2', label: '错误答案 2' },
          { key: 'wrong3', label: '错误答案 3' },
          { key: 'hint', label: '答错时的提示', width: 1.6 },
        ]}
        check={check}
        added={({ plan }) => plan.questions.added + plan.questions.updated}
        leaveLabel="返回"
        onLeave={onDone}
      >
        <p class="muted">一行一道题。答案里有数字，或者是“对”“错”时，错误答案可以空着，会自动配。</p>
      </ManyForm>
    </>
  );
}
