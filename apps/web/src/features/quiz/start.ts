import type { Family, Graph, GraphNode, Kid, Question } from '@kg/core';
import { createQuiz, createReview, reviewPool } from '../../usecases/family/quiz.ts';
import { kidView } from '../../usecases/family/store.ts';
import { speak } from '../../usecases/speech.ts';
import type { Dispatch, QuizSession } from '../app/state.ts';
import { settings } from '../common/settings.ts';

/** 有用不了的题型或一道题都没有，就不能做：不能悄悄少题 */
export const broken = ({ problems, asks }: QuizSession): boolean => problems.length > 0 || asks.length === 0;

export const autoRead = (kid: Kid): boolean => kid.grade <= 2 && settings().autoRead;

/** 数字键盘要不要小数点：一、二年级没学小数，题里没有小数时不放 */
export const showDot = (kid: Kid, question: Question): boolean =>
  kid.grade > 2 || /\d\.\d/.test([question.prompt, ...question.options.map((option) => option.value)].join(' '));

// iPad 要求第一次朗读就发生在点按里，所以出题和读第一题都在点按的事件里做，不能等弹层渲染
const readFirst = (kid: Kid, set: QuizSession): QuizSession => {
  if (!broken(set) && autoRead(kid)) speak(set.asks[0]!.question.prompt);
  return set;
};

export function newQuiz(kid: Kid, family: Family, node: GraphNode): QuizSession {
  const { questions, problems } = createQuiz(node, family.rules.quizCount);
  return readFirst(kid, { node: node.id, problems, asks: questions.map((question) => ({ node: node.id, question })) });
}

/** 混合复习：该复习的知识点里最前面的几个 */
export const newReview = (kid: Kid, family: Family, graph: Graph): QuizSession =>
  readFirst(kid, { node: null, problems: [], asks: createReview(reviewPool(kid.id, family, graph, kidView(kid))) });

/** 路线里的复习：就考这几个 */
export const startReviewOf = (dispatch: Dispatch, kid: Kid, nodes: readonly GraphNode[]): void =>
  dispatch({ type: 'openOverlay', overlay: { type: 'quiz', kid: kid.id, set: readFirst(kid, { node: null, problems: [], asks: createReview(nodes) }) } });

/** 只能在点按的事件处理里调用 */
export const startQuiz = (dispatch: Dispatch, kid: Kid, family: Family, node: GraphNode): void =>
  dispatch({ type: 'openOverlay', overlay: { type: 'quiz', kid: kid.id, set: newQuiz(kid, family, node) } });

export const startReview = (dispatch: Dispatch, kid: Kid, family: Family, graph: Graph): void =>
  dispatch({ type: 'openOverlay', overlay: { type: 'quiz', kid: kid.id, set: newReview(kid, family, graph) } });
