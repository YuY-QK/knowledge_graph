import type { GivenQuestion, GraphNode, TemplateDoc } from '@kg/core';
import { findTemplate, generateQuestions, isVaried, ownProblem } from '@kg/templates';
import { useMemo, useRef, useState } from 'preact/hooks';
import { Button, Card, ConfirmButton, Figure, Notice, RichText, Sheet } from '../../ui/index.ts';
import { dropQuestion, storeQuizzes, useGivenQuestion } from '../../usecases/content/edit.ts';
import { createQuiz } from '../../usecases/family/quiz.ts';
import { Drawing } from '../common/Drawing.tsx';
import { useSave } from '../common/useSave.tsx';
import { ManyQuestions } from './ManyQuestions.tsx';
import { QuestionForm } from './QuestionForm.tsx';
import { QuizForm } from './QuizForm.tsx';
import { Samples } from './Samples.tsx';
import './content.css';

type View = { type: 'list' } | { type: 'question'; id?: string } | { type: 'many' } | { type: 'quiz'; index?: number };

interface Props {
  node: GraphNode;
  /** 全部自己做的模板 */
  templates: readonly TemplateDoc[];
  /** 去新建一个模板，存好后用在这个知识点上 */
  onNewTemplate: () => void;
  onClose: () => void;
}

/** 一个知识点的题目：模板出的、自己写的、看看出来是什么样 */
export function Questions({ node, templates, onNewTemplate, onClose }: Props) {
  const [view, setView] = useState<View>({ type: 'list' });
  const top = useRef<HTMLDivElement>(null);
  const go = (next: View) => {
    setView(next);
    top.current?.closest('dialog')?.scrollTo(0, 0);
  };
  const back = () => go({ type: 'list' });

  return (
    // 在写题时点外面不关；点叉号时没存的内容会留着
    <Sheet title={`题目 · ${node.title}`} wide={view.type === 'many'} closeOnBackdrop={view.type === 'list'} onClose={onClose}>
      <div ref={top} />
      {view.type === 'question' ? (
        <QuestionForm key={view.id ?? 'new'} node={node} question={node.questions.find(({ id }) => id === view.id)} onDone={back} />
      ) : view.type === 'quiz' ? (
        <QuizForm key={view.index ?? 'new'} node={node} templates={templates} index={view.index} onNew={onNewTemplate} onDone={back} />
      ) : view.type === 'many' ? (
        <ManyQuestions node={node} onDone={back} />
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
  // 不用的也列出来，好放回来；和自己写的一样的不重复列
  const given = (node.original?.given ?? []).filter(({ id }) => node.dropped?.includes(id) || node.given.some((one) => one.id === id));
  return (
    <div class="edit">
      <div class="heading">
        <h3>模板出的题（{node.quizzes.length}）</h3>
        <Button onClick={() => go({ type: 'quiz' })}>用一个模板</Button>
      </div>
      <p class="muted">题目自动出，每次的数都不一样。</p>
      {node.quizzes.map((quiz, index) => {
        const found = findTemplate(quiz.template, node.templates);
        const name = found.ok ? found.template.name : '用不了的模板';
        return (
          <Card key={index} title={name}>
            <p>{found.ok ? found.template.description || '我的模板' : found.message}</p>
            <div class="row">
              <Button variant="soft" aria-label={`改范围：${name}`} disabled={!found.ok} onClick={() => go({ type: 'quiz', index })}>
                改范围
              </Button>
              <ConfirmButton
                aria-label={`去掉模板：${name}`}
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
      <div class="heading">
        <h3>自己写的题（{node.questions.length}）</h3>
        <span class="row">
          <Button variant="soft" onClick={() => go({ type: 'question' })}>
            写一道题
          </Button>
          <Button variant="soft" onClick={() => go({ type: 'many' })}>
            一次写很多道
          </Button>
        </span>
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
      {given.length > 0 && (
        <details>
          <summary>自带的题（{node.given.length}）</summary>
          <p>不能改，不想要的可以不用。</p>
          {given.map((question) => (
            <Given
              key={question.id}
              question={question}
              used={!node.dropped?.includes(question.id)}
              busy={save.busy}
              onUse={(use) => void save.run(() => useGivenQuestion(node.id, question.id, use))}
            />
          ))}
        </details>
      )}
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

/** 一道自带的题。每次换数的，给家长看其中一道 */
function Given({ question, used, busy, onUse }: { question: GivenQuestion; used: boolean; busy: boolean; onUse: (use: boolean) => void }) {
  const changing = isVaried(question);
  const { prompt, answer, visual } = useMemo(() => {
    const [one] = changing ? generateQuestions({ quizzes: [], own: [question], count: 1, random: () => 0.5 }).questions : [];
    return one ? { ...one, answer: one.options.find(({ correct }) => correct)!.value } : { ...question, visual: undefined };
  }, [question]);
  const action = used ? '不用这道' : '放回来';
  return (
    <Card title={<RichText text={prompt} />}>
      {visual && <Figure spec={visual} />}
      {question.figure && <Drawing id={question.figure} />}
      <p>
        答案：
        <RichText text={answer} />
        {changing && '　每次换数'}
      </p>
      <Button variant="soft" aria-label={`${action}：${prompt}`} disabled={busy} onClick={() => onUse(!used)}>
        {action}
      </Button>
    </Card>
  );
}
