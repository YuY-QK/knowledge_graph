import type { MistakeMeaning, VisualSpec } from './content.ts';

export interface Option {
  value: string;
  correct: boolean;
  /** 选错时给孩子看的一句提示 */
  hint?: string;
  /** 常见错误的编号，对应 QuizSpec.mistakes 的键 */
  mistake?: string;
  /** 这个错误说明了什么，由知识点资料决定 */
  meaning?: MistakeMeaning;
}

/** 一道选择题。文字里的 {1/2} 表示竖着的分数，{?/12} 表示分子待填 */
export interface Question {
  prompt: string;
  visual?: VisualSpec;
  options: Option[];
  /** 来自知识点的第几个自动题型，或第几道自己出的题 */
  source?: { quiz: number } | { own: number };
}

/** 返回 [0, 1) 的随机数；由外部传入，测试时可以固定 */
export type Random = () => number;
