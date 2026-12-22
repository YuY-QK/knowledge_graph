import type { GraphNode } from '@kg/core';
import { isVaried, ownProblem, quizTemplates } from '@kg/templates';
import { useMemo, useRef, useState } from 'preact/hooks';
import { Button, Card, ConfirmButton, Notice, RichText, Sheet } from '../../ui/index.ts';
import { dropQuestion, storeQuizzes } from '../../usecases/content/edit.ts';
import { createQuiz } from '../../usecases/family/quiz.ts';
import { useSave } from '../common/useSave.tsx';
import { QuestionForm } from './QuestionForm.tsx';
import { QuizForm } from './QuizForm.tsx';
import { Samples } from './Samples.tsx';
import './content.css';

type View = { type: 'list' } | { type: 'question'; id?: string } | { type: 'quiz'; index?: number };

/** 一个知识点的题目：自己出的、自动题型、看看出来是什么样 */
export function Questions({ node, onClose }: { node: GraphNode; onClose: () => void }) {
  const [view, setView] = useState<View>({ type: 'list' });
  const top = useRef<HTMLDivElement>(null);
  const go = (next: View) => {
    setView(next);
    top.current?.closest('dialog')?.scrollTo(0, 0);
  };
  const back = () => go({ type: 'list' });

  return (
    // 在写题时点外面不关；点叉号时没存的内容会留着
    <Sheet title={`题目 · ${node.title}`} closeOnBackdrop={view.type === 'list'} onClose={onClose}>
      <div ref={top} />
      {view.type === 'question' ? (
        <QuestionForm key={view.id ?? 'new'} node={node} question={node.questions.find(({ id }) => id === view.id)} onDone={back} />
      ) : view.type === 'quiz' ? (
        <QuizForm key={view.index ?? 'new'} node={node} index={view.index} onDone={back} />
      ) : (
        <List node={node} go={go} />
      )}
    </Sheet>
  );
}

function List({ node, go }: { node: GraphNode; go: (view: View) => void }) {
  const [round, setRound] = useState(0);
  const save = useSave();
  const set = useMemo(() => createQuiz(node, 5), [node, round]);
  return (
    <div class="edit">
      <div class="heading">
        <h3>自己出的题（{node.questions.length}）</h3>
        <Button onClick={() => go({ type: 'question' })}>出一道题</Button>
      </div>
      {node.questions.map((question) => {
        const problem = ownProblem(question);
        return (
          <Card key={question.id} title={<RichText text={question.prompt} />}>
            <p>
              答案：
              <RichText text={question.answer} />
              {isVaried(question) && `　每次换数：${question.vars}`}
            </p>
            {problem && <Notice tone="bad">{problem}</Notice>}
            <div class="row">
              <Button variant="soft" aria-label={`改：${question.prompt}`} onClick={() => go({ type: 'question', id: question.id })}>
                改
              </Button>
              <ConfirmButton
                aria-label={`删除：${question.prompt}`}
                confirm="再点一次就删除"
                disabled={save.busy}
                onConfirm={() => void save.run(() => dropQuestion(question.id))}
              >
                删除
              </ConfirmButton>
            </div>
          </Card>
        );
      })}
      <div class="heading">
        <h3>自动题型（{node.quizzes.length}）</h3>
        <Button variant="soft" onClick={() => go({ type: 'quiz' })}>
          加一个
        </Button>
      </div>
      {node.quizzes.length === 0 && <p class="muted">程序按题型自动出题，每次都不一样。没有合适的就自己出题。</p>}
      {node.quizzes.map((quiz, index) => {
        const template = quizTemplates.get(quiz.template);
        const name = template?.name ?? quiz.template;
        return (
          <Card key={index} title={name}>
            <p>{template?.description ?? '这个版本不认识这种题型'}</p>
            <div class="row">
              <Button variant="soft" aria-label={`改题型：${name}`} disabled={!template} onClick={() => go({ type: 'quiz', index })}>
                改
              </Button>
              <ConfirmButton
                aria-label={`去掉题型：${name}`}
                confirm="再点一次就去掉"
                disabled={save.busy}
                onConfirm={() => void save.run(() => storeQuizzes(node.id, node.quizzes.filter((_, i) => i !== index)))}
              >
                去掉
              </ConfirmButton>
            </div>
          </Card>
        );
      })}
      {save.error}
      <div class="heading">
        <h3>看看题目</h3>
        {set.questions.length > 0 && (
          <Button variant="text" onClick={() => setRound(round + 1)}>
            换几道
          </Button>
        )}
      </div>
      {set.problems.length > 0 && <Notice tone="bad">{set.problems.join('；')}</Notice>}
      {set.questions.length > 0 ? <Samples questions={set.questions} /> : <p class="muted">还没有题。有了题，孩子才能做题点亮它。</p>}
    </div>
  );
}
