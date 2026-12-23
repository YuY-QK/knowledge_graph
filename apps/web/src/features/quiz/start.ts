import type { Family, GraphNode, Kid, Question } from '@kg/core';
import type { QuizSet } from '@kg/templates';
import { createQuiz } from '../../usecases/family/quiz.ts';
import { speak } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { settings } from '../common/settings.ts';

/** 有用不了的题型或一道题都没有，就不能做：不能悄悄少题 */
export const broken = (set: QuizSet): boolean => set.problems.length > 0 || set.questions.length === 0;

export const autoRead = (kid: Kid): boolean => kid.grade <= 2 && settings().autoRead;

/** 数字键盘要不要小数点：一、二年级没学小数，题里没有小数时不放 */
export const showDot = (kid: Kid, question: Question): boolean =>
  kid.grade > 2 || /\d\.\d/.test([question.prompt, ...question.options.map((option) => option.value)].join(' '));

export const newQuiz = (kid: Kid, family: Family, node: GraphNode): QuizSet => {
  const set = createQuiz(node, family.rules.quizCount);
  // iPad 要求第一次朗读就发生在点按里，所以出题和读第一题都在点按的事件里做，不能等弹层渲染
  if (!broken(set) && autoRead(kid)) speak(set.questions[0]!.prompt);
  return set;
};

/** 只能在点按的事件处理里调用 */
export function startQuiz(dispatch: Dispatch, kid: Kid, family: Family, node: GraphNode): void {
  const set = newQuiz(kid, family, node);
  dispatch({ type: 'openOverlay', overlay: { type: 'quiz', kid: kid.id, node: node.id, set } });
}
