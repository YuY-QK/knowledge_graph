// 知识点有没有题。单独一个文件：读数据的 store.ts 也要用，不能和出题的互相引用
import type { GraphNode } from '@kg/core';
import { sentenceAsks } from '@kg/templates';
import { canHearEnglish } from '../speech.ts';

/** 英语的单词和句子、语文的字词和诗文，能不能一直出新题 */
export const hasLanguage = ({ words = [], sentences = [], chars = [], phrases = [], recite }: GraphNode): boolean => words.length + chars.length + phrases.length > 0 || recite !== undefined || sentences.some((_, at) => sentenceAsks(sentences, at, canHearEnglish()).length > 0);

/** 自带的题；这台设备读不了英语时，去掉要听的 */
export const givenOf = (node: GraphNode) => (canHearEnglish() ? node.given : node.given.filter(({ say }) => say === undefined));

export const hasQuiz = (node: GraphNode): boolean => node.quizzes.length + node.questions.length + givenOf(node).length > 0 || hasLanguage(node);
