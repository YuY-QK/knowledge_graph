import {
  answerPlacement, applyPlacement, deletePlacement, endPlacement, extendPlacement, placementState, startPlacement,
  type Book, type Graph, type GraphNode, type Kid, type Option, type Placement, type PlacementAnswer, type PlacementState, type Question, type StarChange,
} from '@kg/core';
import { generateQuestions, isTyped, quizTemplates } from '@kg/templates';
import { createQuiz, hasQuiz, plain, quizSources } from './quiz.ts';
import { act, viewingSubject } from './store.ts';

/** 内容改了以后知识点是新的对象，会重新算 */
const askable = new WeakMap<GraphNode, boolean>();

/** 有没有题能考。题目有问题的不考 */
export function canAsk(node: GraphNode): boolean {
  let known = askable.get(node);
  if (known === undefined) {
    const set = hasQuiz(node) ? createQuiz(node, 1) : null;
    known = set !== null && set.problems.length === 0 && set.questions.length > 0;
    askable.set(node, known);
  }
  return known;
}

export const stateOf = (graph: Graph, placement: Pick<Placement, 'book' | 'answers' | 'limit'>): PlacementState => placementState(graph, placement, canAsk);

const answerOf = (question: Question) => question.options.find((option) => option.correct)!.value;

/** 一次多出几道，好避开考过的 */
const TRIES = 5;

/**
 * 出一道这次没考过的。选的可能是猜对的，所以自带的模板都改成自己填，填不了的才选；
 * 自己做的模板和写好的题，照写的来。没有新的题了就没有。
 */
export function placementQuestion(node: GraphNode, asked: readonly Pick<PlacementAnswer, 'node' | 'prompt' | 'answer'>[]): Question | undefined {
  const sources = quizSources(node);
  const quizzes = sources.quizzes.map((quiz) => (quizTemplates.has(quiz.template) ? { ...quiz, params: { ...quiz.params, answer: 'fill' } } : quiz));
  const { questions } = generateQuestions({ ...sources, quizzes, count: TRIES, random: Math.random });
  return questions.find((question) => !asked.some((one) => one.node === node.id && one.prompt === plain(question.prompt) && one.answer === plain(answerOf(question))));
}

/** 下一道题；摸底做完了是 null。没有新的题时重复也比考不了好 */
export function nextQuestion(graph: Graph, placement: Placement): { node: string; question: Question } | null {
  const { next } = stateOf(graph, placement);
  const node = next === null ? undefined : graph.byId.get(next);
  const question = node && (placementQuestion(node, placement.answers) ?? placementQuestion(node, []));
  return question ? { node: node.id, question } : null;
}

/** 答的这一道记成什么样。option 是 null 表示说“不会” */
export function placementAnswer(node: GraphNode, question: Question, option: Option | null, before: readonly PlacementAnswer[]): PlacementAnswer {
  const asked = { node: node.id, prompt: plain(question.prompt), answer: plain(answerOf(question)) };
  return {
    ...asked,
    given: option ? plain(option.value) : '',
    result: option === null ? 'skip' : option.correct ? 'right' : 'wrong',
    sure: isTyped(question),
    final: placementQuestion(node, [...before, asked]) === undefined,
  };
}

/** 考页面上正在看的学科 */
export const beginPlacement = (kid: Pick<Kid, 'id' | 'grade'>, book: Book) => {
  const subject = viewingSubject();
  return act((ctx, family) => startPlacement(ctx, family, { kid, book, subject }));
};
export const storeAnswer = (id: string, answer: PlacementAnswer) => act((ctx, family, graph) => answerPlacement(ctx, family, graph, canAsk, { id, answer }));
export const stopPlacement = (id: string) => act((ctx, family) => endPlacement(ctx, family, id));
export const continuePlacement = (kid: Pick<Kid, 'id' | 'grade'>, id: string) => act((_, family) => extendPlacement(family, kid, id));
export const removePlacement = (id: string) => act((_, family) => deletePlacement(family, id));
export const storeResult = (id: string, stars: readonly StarChange[]) => act((ctx, family) => applyPlacement(ctx, family, id, stars));
