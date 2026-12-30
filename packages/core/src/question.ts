import type { MistakeMeaning, VisualSpec } from './content.ts';

export interface Option {
  value: string;
  correct: boolean;
  /** 选项是图时，题图的编号；这时不显示文字 */
  figure?: string;
  /** 选错时给孩子看的一句提示 */
  hint?: string;
  /** 常见错误的编号，对应 QuizSpec.mistakes 的键 */
  mistake?: string;
  /** 这个错误说明了什么，由知识点资料决定 */
  meaning?: MistakeMeaning;
}

/** 一道题。文字里的 {1/2} 表示竖着的分数，{?/12} 表示分子待填 */
export interface Question {
  prompt: string;
  visual?: VisualSpec;
  /** 题图的编号 */
  figure?: string;
  /** 让孩子自己填时也有选项，不给孩子看，用来认出常见的错 */
  options: Option[];
  /** 答错时的提示，选项自己写了的先用选项的 */
  hint?: string;
  /** 孩子自己填答案，不从选项里选 */
  fill?: true;
  /** 得数可能是负数 */
  signed?: true;
  /** 分数要约成最简 */
  lowest?: true;
  /** 要听的：英语，或者带着要写的字的词 */
  say?: string;
  /** 做题前要读的英语短文 */
  passage?: string;
  /** 用字母拼出来：要填的字母写成 _，如 l_v_ly，全拼就全是 _ */
  letters?: string;
  /** 连词成句：打乱的词，句末的标点不在里面。有 cloze 时是可以填进空里的字，会多几个用不上的 */
  tiles?: string[];
  /** 背诵填空：要填的字写成 _，如“但悲不见___，” */
  cloze?: string;
  /** 手写这个字 */
  write?: string;
  /** 来自知识点的第几个自动题型、第几道自己出的题、第几个单词、第几个句子、第几个字或第几句要背的 */
  source?: { quiz: number } | { own: number } | { word: number } | { sentence: number } | { char: number } | { phrase: number } | { line: number };
}

/** 返回 [0, 1) 的随机数；由外部传入，测试时可以固定 */
export type Random = () => number;
