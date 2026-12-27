// 讲一讲的提示：讲之前给几个关键词，讲完给一段参考讲解。家长写了就用家长的，没写的从说明、例题和要点里来
import type { NodeDoc } from './content.ts';

export const MAX_KEYWORDS = 5;
/** 说明、例题的解释、要点：前面找到的少于几个，才接着看这一个 */
const ENOUGH = [1, 3, 2];

/** 例题写成“题目、答案：…、解释”三段的，把题目和后面的分开 */
export function readExample(example: string): { question: string; solution: string } {
  const at = example.indexOf('\n答案：');
  return at < 0 ? { question: example, solution: '' } : { question: example.slice(0, at), solution: example.slice(at + 1) };
}

/** 家长写的关键词，用顿号、逗号、分号或换行隔开 */
export const splitKeywords = (text: string): string[] => [...new Set(text.split(/[、，,;；\n]/).map((word) => word.trim()).filter(Boolean))];

/** 一个字的词只在并列着写时才算（“根、茎、叶”），不然“根据”“东西”里也会认出来 */
const place = (text: string, word: string): number => {
  if ([...word].length > 1) return text.indexOf(word);
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) if (text[at - 1] === '、' || text[at + 1] === '、') return at;
  return -1;
};

/** 一段话里有词表里的哪些词，按出现的先后。先认长的，认过的字不再认：“公倍数”里的“倍数”不算 */
function termsIn(text: string, terms: readonly string[]): string[] {
  const found: { word: string; at: number }[] = [];
  let rest = text;
  for (const word of [...terms].sort((a, b) => b.length - a.length)) {
    const at = place(rest, word);
    if (at < 0) continue;
    found.push({ word, at });
    rest = [...word].length > 1 ? rest.split(word).join('|'.repeat(word.length)) : rest;
  }
  return found.sort((a, b) => a.at - b.at).map(({ word }) => word);
}

/**
 * 讲之前给孩子的关键词。先从说明里找，不够再看例题的解释，还不够才看要点；名字里就有的不算提示。
 * 一个也认不出来就是空的，页面上不显示。
 */
export function tellingKeywords(node: Pick<NodeDoc, 'title' | 'summary' | 'example' | 'keyPoints' | 'keywords'>, terms: readonly string[]): string[] {
  if (node.keywords?.length) return node.keywords;
  const words: string[] = [];
  const sources = [node.summary, readExample(node.example).solution, node.keyPoints.join('。')];
  sources.forEach((text, i) => {
    if (words.length < ENOUGH[i]!) words.push(...termsIn(text, terms).filter((word) => !node.title.includes(word) && !words.includes(word)));
  });
  return words.slice(0, MAX_KEYWORDS);
}

/** 说明多半写成“会……”“知道……”，是要做到什么；接在“就是要”后面才像说话 */
const GOAL = /^(会|能|知道|认识|初步|理解|了解|观察|观测|用|按|把|比较|说出|区分|设计|制作|做|测试|评估|通过|调查|解剖|研究|推测|模拟|利用|根据|借助|学会|养成|改进|布置|建造|拼|挖掘|整理|探索|综合|介绍|解决|想出|种植|明确|分类|收集|画)/;
const ended = (text: string): string => (/[。！？…]$/.test(text) ? text : `${text}。`);
/** 写给做题用的话，讲的时候用不上 */
const spoken = (text: string): string => text.replace(/（[^（）]*(?:作答|只写)[^（）]*）/g, '');
const joined = (text: string): string => text.split('\n').map((line) => line.trim()).filter(Boolean).map(ended).join('');

/**
 * 讲完以后看的参考讲解，照着“是怎么回事、举一个例子”的顺序说，一段一行。家长写了就用家长的；
 * 说明和例题都没有的，没有参考。只用例题，不拿练习里的题当例子，免得漏了答案。
 */
export function sampleTelling(node: Pick<NodeDoc, 'title' | 'summary' | 'example' | 'telling'>): string {
  if (node.telling) return node.telling;
  const { question, solution } = readExample(node.example);
  const name = `「${node.title}」`;
  // “答案：是……”不说成“答案是是”，“是的”直接说；数字和字之间空一格
  const answer = solution.replace(/^答案：(?=是的)/, '').replace(/^答案：(?:是(?=[^\n]))?/, '答案是').replace(/^答案是(?=[\d{−])/, '答案是 ');
  return [
    node.summary && (GOAL.test(node.summary) ? `学${name}，就是要${ended(node.summary)}` : `${name}是这样的：${ended(node.summary)}`),
    question && `举个例子：${joined(spoken(question))}${answer && joined(answer)}`,
  ].filter(Boolean).join('\n');
}
