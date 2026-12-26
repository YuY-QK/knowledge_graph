import {
  finishParts, interleave, MIXED_EACH, MIXED_NODES, mixedPool, type Family, type Graph, type GraphNode, type KidView, type Option, type Question, type QuizPart,
  type WrongAnswer,
} from '@kg/core';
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

/** 一次做题里的一道，和它考的知识点 */
export interface Asked {
  node: string;
  question: Question;
}

/** 该复习的全部知识点，最该先做的在前 */
export function reviewPool(kid: string, family: Family, graph: Graph, view: KidView): GraphNode[] {
  const usable = (id: string) => {
    const node = graph.byId.get(id);
    return node !== undefined && !node.hidden && hasQuiz(node);
  };
  const tasks = family.tasks.filter((task) => task.kid === kid && task.kind === 'quiz' && task.doneAt === null).map((task) => task.node);
  return mixedPool(view, tasks, usable).map((id) => graph.byId.get(id)!);
}

/** 混合复习出题：最前面的几个知识点，每个两道，轮着排。题目有问题的知识点跳过，单独做它时会说明 */
export function createReview(pool: readonly GraphNode[]): Asked[] {
  const groups: Asked[][] = [];
  for (const node of pool) {
    if (groups.length === MIXED_NODES) break;
    const { questions, problems } = createQuiz(node, MIXED_EACH);
    if (problems.length === 0 && questions.length > 0) groups.push(questions.map((question) => ({ node: node.id, question })));
  }
  return interleave(groups);
}

/** 做错后换一道同类的；asked 是这次出过的全部题 */
export const createSimilar = (node: GraphNode, wrong: Question, asked: readonly Question[]): Question | undefined =>
  similarQuestion(quizSources(node), wrong, asked, Math.random);

/** {1/2} 写成 1/2，用在错题和摸底的说明里 */
export const plain = (text: string) => text.replace(/\{([^{}/]*)\/([^{}/]*)\}/g, '$1/$2').replace(/\s*\n\s*/g, '，');

export function describeWrong(question: Question, chosen: Option): WrongAnswer {
  const answer = question.options.find((option) => option.correct)!;
  const text = `${plain(question.prompt)}${question.figure || answer.figure ? '（题里有图）' : ''}　${question.fill ? '填了' : '选了'} ${plain(chosen.value)}，正确答案是 ${plain(answer.value)}`;
  const { prompt, figure, visual, fill, options } = question;
  const asked = {
    prompt,
    ...(!fill && { options: options.map((option) => ({ value: option.value, ...(option.figure && { figure: option.figure }) })) }),
    ...(figure && { figure }),
    ...(visual && { visual }),
  };
  return { text, asked, ...(chosen.meaning?.root !== undefined && { root: chosen.meaning.root }) };
}

/** 把 describeWrong 写的一句拆开，分行给孩子看。家长自己记的没有固定写法，拆不开就是 null */
export function splitWrong(text: string): { question: string; mine: string; answer: string } | null {
  const found = /^([\s\S]*)　(?:填了|选了) ([\s\S]*)，正确答案是 ([\s\S]*)$/.exec(text);
  return found && { question: found[1]!, mine: found[2]!, answer: found[3]! };
}

/** 做错的一次，和它是哪个知识点的 */
export type AskedWrong = WrongAnswer & { node: string };

/** 按知识点分开。results 是已经答过的，和 asks 一一对应；后面还没答的，它的知识点就不算做完 */
export function partsOf(asks: readonly Asked[], results: readonly ('right' | 'fixed' | 'wrong')[], wrong: readonly AskedWrong[]): QuizPart[] {
  return [...new Set(asks.map(({ node }) => node))].map((node) => {
    const mine = asks.flatMap((ask, i) => (ask.node === node ? [results[i]] : []));
    return {
      node,
      total: mine.length,
      right: mine.filter((result) => result === 'right' || result === 'fixed').length,
      wrong: wrong.filter((one) => one.node === node).map(({ node: _, ...one }) => one),
      done: !mine.includes(undefined),
    };
  });
}

/** 学习记录、错题、任务一次存好；没答完的知识点只记做错的。返回通过了的知识点 */
export const submitQuiz = async (kid: string, parts: readonly QuizPart[]): Promise<string[]> => (await act((ctx, family) => finishParts(ctx, family, kid, parts))).passed;
