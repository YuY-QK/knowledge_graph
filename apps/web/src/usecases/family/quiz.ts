import { abandonQuiz, finishQuiz, type GraphNode, type Option, type Question, type QuizOutcome, type WrongAnswer } from '@kg/core';
import { generateQuestions, similarQuestion, type QuizSet } from '@kg/templates';
import { act } from './store.ts';

export const hasQuiz = (node: GraphNode): boolean => node.quizzes.length + node.questions.length > 0;

export const createQuiz = (node: GraphNode, count: number): QuizSet =>
  generateQuestions({ quizzes: node.quizzes, own: node.questions, templates: node.templates, count, random: Math.random });

/** 做错后换一道同类的；asked 是这次出过的全部题 */
export const createSimilar = (node: GraphNode, wrong: Question, asked: readonly Question[]): Question | undefined =>
  similarQuestion({ quizzes: node.quizzes, own: node.questions, templates: node.templates }, wrong, asked, Math.random);

/** {1/2} 写成 1/2，用在错题和摸底的说明里 */
export const plain = (text: string) => text.replace(/\{([^{}/]*)\/([^{}/]*)\}/g, '$1/$2').replace(/\s*\n\s*/g, '，');

export function describeWrong(question: Question, chosen: Option): WrongAnswer {
  const answer = question.options.find((option) => option.correct)!;
  const text = `${plain(question.prompt)}　${question.fill ? '填了' : '选了'} ${plain(chosen.value)}，正确答案是 ${plain(answer.value)}`;
  return chosen.meaning?.root === undefined ? { text } : { text, root: chosen.meaning.root };
}

/** 做完了：学习记录、错题、任务一次存好 */
export const submitQuiz = (quiz: { kid: string; node: string; total: number; right: number; wrong: WrongAnswer[] }): Promise<QuizOutcome> =>
  act((ctx, family) => finishQuiz(ctx, family, quiz));

/** 中途退出：做错的照记 */
export const leaveQuiz = (quiz: { kid: string; node: string; wrong: WrongAnswer[] }) => act((ctx) => abandonQuiz(ctx, quiz));
