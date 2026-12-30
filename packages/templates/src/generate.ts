import type { Question, QuizSpec, Random, TemplateDoc } from '@kg/core';
import { askChineseAgain, charSource, lineSource, phraseSource, type ChineseSources } from './chinese.ts';
import { findTemplate } from './custom.ts';
import { validate } from './draw.ts';
import { askAgain, sentenceSource, wordSource, type EnglishSources } from './english.ts';
import { asFill } from './fill.ts';
import { valueKey } from './fraction.ts';
import { isVaried, ownQuestion, writingProblem } from './own.ts';
import { shuffle } from './random.ts';
import { prepareVaried, type VariedInput } from './varied.ts';

/** 一个知识点能用的题 */
export interface QuizSources extends EnglishSources, ChineseSources {
  /** 模板出的题：自带的或自己做的 */
  quizzes: readonly QuizSpec[];
  /** 自己出的题和自带的题，固定的和变数的都在里面 */
  own?: readonly VariedInput[];
  /** quizzes 里用到的、家长自己做的模板 */
  templates?: readonly TemplateDoc[];
}

export interface QuizRequest extends QuizSources {
  count: number;
  random: Random;
  /** 有能一直出新题的来源时，最多混进几道固定的题；不写就是一半，只有英语句子的留一道给句子 */
  ownMixed?: number;
  /** 已经出过的题，尽量不再出 */
  avoid?: readonly Question[];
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
 * 自动题型和变数题能一直出新题，轮流用；固定的题混在里面。
 * 只有固定的题时，不够就有几道出几道。
 */
export function generateQuestions({ quizzes, own = [], templates = [], count, random, ownMixed, avoid = [], ...language }: QuizRequest): QuizSet {
  const problems: string[] = [];
  const sources: (() => Question)[] = [];
  quizzes.forEach((quiz, index) => {
    const found = findTemplate(quiz.template, templates);
    if (!found.ok) return void problems.push(found.message);
    const { template } = found;
    const resolved = validate(template, quiz.params);
    if (resolved.ok) sources.push(() => ({ ...withMeaning(template.generate(resolved.params, random), quiz), source: { quiz: index } }));
    else problems.push(`模板“${template.name}”：${resolved.message}`);
  });
  const fixed: Question[] = [];
  const asked = new Set(avoid.map(identity));
  own.forEach((item, index) => {
    const bad = (message: string) => void problems.push(`自己出的题“${item.prompt.trim()}”：${message}`);
    const problem = writingProblem(item);
    if (problem) return bad(problem);
    const finish = (question: Question): Question => ({ ...(item.fill ? asFill(question) : question), source: { own: index } });
    if (!isVaried(item)) return void fixed.push(finish(ownQuestion(item, random)));
    const varied = prepareVaried(item);
    if (!varied.ok) return bad(varied.message);
    sources.push(() => finish(varied.make(random)));
  });
  // 句型、对话的星，写好的题考得更准，句子只搭一道
  const some = sources.length === 0 ? count - 1 : Math.floor(count / 2);
  for (const source of [wordSource(language, count, random), sentenceSource(language, random), charSource(language, count, random), phraseSource(language, count, random), lineSource(language, count, random)]) if (source) sources.push(source);
  const mixed = language.words?.length || language.phrases?.length ? Math.floor(count / 2) : some;
  const fresh = fixed.filter((question) => !asked.has(identity(question)));
  const room = sources.length ? Math.min(ownMixed ?? Math.max(1, mixed), count) : count;
  const result = shuffle(random, fresh).slice(0, room);

  const seen = new Set([...asked, ...result.map(identity)]);
  // 轮流用各个来源，从哪个开始随机
  const order = shuffle(random, sources);
  for (let turn = 0; sources.length && result.length < count; turn++) {
    let question: Question | undefined;
    // 先在轮到的来源里找没出过的，它的变化用完了再换别的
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

/**
 * 做错后换一道同类的：同一个来源，尽量不和出过的重复。
 * 英语的单词、句子，语文的字、诗句，换一种问法再考一次。
 * 固定的题没有同类，用任一自动题型或变数题代替；都没有就换一道这次没出过的固定题，再没有就不补。
 */
export function similarQuestion({ quizzes, own = [], templates = [], ...language }: QuizSources, wrong: Question, avoid: readonly Question[], random: Random): Question | undefined {
  const { source } = wrong;
  const make = (sources: QuizSources, mixed: number) => generateQuestions({ ...sources, templates, count: 1, random, avoid, ownMixed: mixed }).questions[0];
  if (source && 'quiz' in source && quizzes[source.quiz]) {
    const question = make({ quizzes: [quizzes[source.quiz]!] }, 0);
    return question && { ...question, source };
  }
  if (source && 'own' in source && own[source.own] && isVaried(own[source.own]!)) {
    const question = make({ quizzes: [], own: [own[source.own]!] }, 0);
    return question && { ...question, source };
  }
  const again = askAgain(language, wrong, random) ?? askChineseAgain(language, wrong, random);
  if (again) return again;
  // 英语、语文里写好的题，换一道写好的更像同类
  const { words, sentences, chars, phrases, recite } = language;
  return make({ quizzes, own, ...language }, words?.length || sentences?.length || chars?.length || phrases?.length || recite ? 1 : 0);
}
