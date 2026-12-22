import type { VisualSpec } from './content.ts';

export interface Option {
  value: string;
  correct: boolean;
  /** 选错时给孩子看的一句提示 */
  hint?: string;
  /** 常见错误的编号，对应 QuizSpec.mistakes 的键 */
  mistake?: string;
}

/** 一道选择题。文字里的 {1/2} 表示竖着的分数，{?/12} 表示分子待填 */
export interface Question {
  prompt: string;
  visual?: VisualSpec;
  options: Option[];
}

/** 返回 [0, 1) 的随机数；由外部传入，测试时可以固定 */
export type Random = () => number;
