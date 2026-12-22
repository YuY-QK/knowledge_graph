import type { Question, QuizSpec, Random } from '@kg/core';
import { validate } from './draw.ts';
import { valueKey } from './fraction.ts';
import { ownProblem, ownQuestion, type OwnQuestion } from './own.ts';
import { quizTemplates } from './quiz/index.ts';
import { shuffle } from './random.ts';

export interface QuizRequest {
  /** 这个知识点的自动题型 */
  quizzes: readonly QuizSpec[];
  /** 家长自己出的题 */
  own?: readonly OwnQuestion[];
  count: number;
  random: Random;
  /** 有自动题型时，最多混进几道自己出的题 */
  ownMixed?: number;
}

/** 题干、图和答案都相同，算同一道题 */
const identity = (question: Question) =>
  JSON.stringify([question.prompt, question.visual ?? null, valueKey(question.options.find((o) => o.correct)!.value)]);

/** 资料里写明的错误含义，跟着选项一起给出去 */
function withMeaning(question: Question, quiz: QuizSpec): Question {
  const options = question.options.map((option) => {
    const meaning = option.mistake === undefined ? undefined : quiz.mistakes?.[option.mistake];
    return meaning ? { ...option, meaning } : option;
  });
  return { ...question, options };
}

export interface QuizSet {
  questions: Question[];
  /** 没用上的题型和题目，以及原因；要告诉家长，不能悄悄丢掉 */
  problems: string[];
}

/**
 * 出一组题。用不了的题型和自己出的题会跳过，原因放在 problems 里。
 * 没有可用的自动题型时只用自己出的题，不够就有几道出几道。
 */
export function generateQuestions({ quizzes, own = [], count, random, ownMixed = 1 }: QuizRequest): QuizSet {
  const problems: string[] = [];
  const sources = quizzes.flatMap((quiz) => {
    const template = quizTemplates.get(quiz.template);
    const resolved = template && validate(template, quiz.params);
    if (resolved?.ok) return [() => withMeaning(template!.generate(resolved.params, random), quiz)];
    problems.push(resolved ? `题型“${template!.name}”：${resolved.message}` : `不认识的题型：${quiz.template}`);
    return [];
  });
  const usable = own.filter((item) => {
    const problem = ownProblem(item);
    if (problem) problems.push(`自己出的题“${item.prompt.trim()}”：${problem}`);
    return !problem;
  });
  const mine = shuffle(random, usable)
    .slice(0, sources.length ? Math.min(ownMixed, count) : count)
    .map((item) => ownQuestion(item, random));

  const result = [...mine];
  const seen = new Set(result.map(identity));
  // 轮流用各个题型，从哪个开始随机
  const order = shuffle(random, sources);
  for (let turn = 0; sources.length && result.length < count; turn++) {
    let question: Question | undefined;
    // 先在轮到的题型里找没出过的，它的变化用完了再换别的
    for (let other = 0; other < order.length && !question; other++) {
      for (let tries = 0; tries < 50 && !question; tries++) {
        const next = order[(turn + other) % order.length]!();
        if (!seen.has(identity(next))) question = next;
      }
    }
    question ??= order[turn % order.length]!();
    seen.add(identity(question));
    result.push(question);
  }
  return { questions: shuffle(random, result), problems };
}
