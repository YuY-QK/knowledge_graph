import {
  finishParts, interleave, MIXED_EACH, MIXED_NODES, mixedPool, type Family, type Graph, type GraphNode, type KidView, type Mistake, type Option, type Question, type QuizPart,
  type WrongAnswer,
} from '@kg/core';
import { askedText, generateQuestions, isTyped, isVaried, sentenceAsks, similarQuestion, type QuizSet, type QuizSources } from '@kg/templates';
import { canHearEnglish } from '../speech.ts';
import { act, familyState } from './store.ts';

/** 英语的单词和句子、语文的字词和诗文，能不能一直出新题 */
const hasLanguage = ({ words = [], sentences = [], chars = [], phrases = [], recite }: GraphNode): boolean => words.length + chars.length + phrases.length > 0 || recite !== undefined || sentences.some((_, at) => sentenceAsks(sentences, at, canHearEnglish()).length > 0);

/** 自带的题；这台设备读不了英语时，去掉要听的 */
const givenOf = (node: GraphNode) => (canHearEnglish() ? node.given : node.given.filter(({ say }) => say === undefined));

export const hasQuiz = (node: GraphNode): boolean => node.quizzes.length + node.questions.length + givenOf(node).length > 0 || hasLanguage(node);

/** 这个知识点能出的题：模板的、自己写的、自带的 */
export const quizSources = (node: GraphNode): QuizSources => ({
  quizzes: node.quizzes, own: [...node.questions, ...givenOf(node)], templates: node.templates,
  ...(node.words && { words: node.words }), ...(node.sentences && { sentences: node.sentences }),
  ...(node.chars && { chars: node.chars }), ...(node.phrases && { phrases: node.phrases }), ...(node.recite && { recite: node.recite }), listen: canHearEnglish(),
});

/** 单词和字词答得快，一次至少考这么多个 */
const LEAST_WORDS = 6;

/** 一次做几道：单词、字词多考几个；题目固定、又不够数的，有几道做几道 */
export function quizSize(node: GraphNode, count: number): number {
  const words = node.words?.length ?? node.chars?.length ?? node.phrases?.length ?? 0;
  if (words > 0) return Math.max(count, Math.min(LEAST_WORDS, words));
  const own = [...node.questions, ...givenOf(node)];
  return node.quizzes.length > 0 || hasLanguage(node) || own.some(isVaried) ? count : Math.min(count, own.length);
}

const MISSED_DAYS = 30;
/** 这个孩子没订正的、最近错过的单词、字词和诗句，新错的在前。下次先考它们 */
export function missedWords(mistakes: readonly Mistake[], kid: string, node: GraphNode, now: number): string[] {
  const answers = mistakes
    .filter((one) => one.kid === kid && one.node === node.id && (one.fixedAt === null || one.at > now - MISSED_DAYS * 86_400_000))
    .sort((a, b) => b.at - a.at)
    .map(({ text }) => splitWrong(text)?.answer);
  const all = [
    ...(node.words ?? []).map(({ en, zh }) => ({ key: en, answers: [en, zh] })),
    ...(node.chars ?? []).map(({ char }) => ({ key: char, answers: [char] })),
    ...(node.phrases ?? []).map(({ text, means, near, against }) => ({ key: text, answers: [text, means, near, against] })),
    ...(node.recite?.lines ?? []).map(({ text, means }) => ({ key: text, answers: [text, means] })),
  ];
  return [...new Set(answers.flatMap((answer) => all.filter((one) => answer !== undefined && one.answers.includes(answer)).map(({ key }) => key)))];
}

/** 写了 kid，就先考他错过的 */
export function createQuiz(node: GraphNode, count: number, kid?: string): QuizSet {
  const state = familyState();
  const missed = kid !== undefined && hasLanguage(node) && state.status === 'ready' ? missedWords(state.family.mistakes, kid, node, Date.now()) : [];
  return generateQuestions({ ...quizSources(node), missed, count, random: Math.random });
}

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
export function createReview(pool: readonly GraphNode[], kid?: string): Asked[] {
  const groups: Asked[][] = [];
  for (const node of pool) {
    if (groups.length === MIXED_NODES) break;
    const { questions, problems } = createQuiz(node, MIXED_EACH, kid);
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
  const ask = askedText(question);
  const text = `${plain(ask)}${question.figure || answer.figure ? '（题里有图）' : ''}　${isTyped(question) ? '填了' : '选了'} ${plain(chosen.value)}，正确答案是 ${plain(answer.value)}`;
  const { passage, figure, visual, options } = question;
  const asked = {
    prompt: passage ? `${passage}\n${ask}` : ask,
    ...(!isTyped(question) && { options: options.map((option) => ({ value: option.value, ...(option.figure && { figure: option.figure }) })) }),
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

/** 一次做题存到哪了 */
export interface QuizKeeper {
  /** 把到现在为止的存下来，每答一道就存。没答完的知识点只记做错的，答完的连学习记录、任务一起存，每个只算一次 */
  keep: (parts: readonly QuizPart[]) => Promise<void>;
  /** 通过了的知识点 */
  passed: () => string[];
}

export function keepQuiz(kid: string): QuizKeeper {
  const done = new Set<string>();
  const passed: string[] = [];
  let last: Promise<void> = Promise.resolve();
  const save = async (parts: readonly QuizPart[]) => {
    // 算过的不能再算一次，只补后来标的错因
    const rest = parts.map((part) => (done.has(part.node) ? { ...part, done: false } : part));
    const result = await act((ctx, family) => finishParts(ctx, family, kid, rest));
    for (const part of rest) if (part.done) done.add(part.node);
    passed.push(...result.passed);
  };
  return {
    // 一次接一次存，前一次没存成也不影响后一次
    keep: (parts) => (last = last.catch(() => {}).then(() => save(parts))),
    passed: () => [...passed],
  };
}
