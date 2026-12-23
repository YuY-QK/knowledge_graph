import { abandonQuiz, finishQuiz, type GraphNode, type Option, type Question, type QuizOutcome, type WrongAnswer } from '@kg/core';
import { generateQuestions, isVaried, similarQuestion, type QuizSet, type QuizSources } from '@kg/templates';
import { act } from './store.ts';

export const hasQuiz = (node: GraphNode): boolean => node.quizzes.length + node.questions.length + node.given.length > 0;

/** 这个知识点能出的题：模板的、自己写的、自带的 */
export const quizSources = (node: GraphNode): QuizSources => ({ quizzes: node.quizzes, own: [...node.questions, ...node.given], templates: node.templates });

/** 一次做几道：题目固定、又不够数的，有几道做几道 */
export const quizSize = (node: GraphNode, count: number): number =>
  node.quizzes.length > 0 || [...node.questions, ...node.given].some(isVaried) ? count : Math.min(count, node.questions.length + node.given.length);

export const createQuiz = (node: GraphNode, count: number): QuizSet =>
  generateQuestions({ ...quizSources(node), count, random: Math.random });

/** 做错后换一道同类的；asked 是这次出过的全部题 */
export const createSimilar = (node: GraphNode, wrong: Question, asked: readonly Question[]): Question | undefined =>
  similarQuestion(quizSources(node), wrong, asked, Math.random);

/** {1/2} 写成 1/2，用在错题和摸底的说明里 */
export const plain = (text: string) => text.replace(/\{([^{}/]*)\/([^{}/]*)\}/g, '$1/$2').replace(/\s*\n\s*/g, '，');

export function describeWrong(question: Question, chosen: Option): WrongAnswer {
  const answer = question.options.find((option) => option.correct)!;
  const text = `${plain(question.prompt)}${question.figure || answer.figure ? '（题里有图）' : ''}　${question.fill ? '填了' : '选了'} ${plain(chosen.value)}，正确答案是 ${plain(answer.value)}`;
  return chosen.meaning?.root === undefined ? { text } : { text, root: chosen.meaning.root };
}

/** 把 describeWrong 写的一句拆开，分行给孩子看。家长自己记的没有固定写法，拆不开就是 null */
export function splitWrong(text: string): { question: string; mine: string; answer: string } | null {
  const found = /^([\s\S]*)　(?:填了|选了) ([\s\S]*)，正确答案是 ([\s\S]*)$/.exec(text);
  return found && { question: found[1]!, mine: found[2]!, answer: found[3]! };
}

/** 做完了：学习记录、错题、任务一次存好 */
export const submitQuiz = (quiz: { kid: string; node: string; total: number; right: number; wrong: WrongAnswer[] }): Promise<QuizOutcome> =>
  act((ctx, family) => finishQuiz(ctx, family, quiz));

/** 中途退出：做错的照记 */
export const leaveQuiz = (quiz: { kid: string; node: string; wrong: WrongAnswer[] }) => act((ctx) => abandonQuiz(ctx, quiz));
