import type { Json } from './records.ts';

export interface Book {
  /** 1 到 9，7 到 9 是初中 */
  grade: number;
  /** 1 上册，2 下册 */
  term: 1 | 2;
  unit?: string;
  edition?: string;
}

/** 插图：type 是插图模板的编号，其余是它的参数 */
export interface VisualSpec {
  type: string;
  [param: string]: Json;
}

/** 某种常见错误说明了什么：没弄懂更早的知识点，或者和另一个知识点弄混了 */
export interface MistakeMeaning {
  root?: string;
  confusedWith?: string;
}

export interface QuizSpec {
  template: string;
  params: Record<string, Json>;
  /** 键是题型模板里定义的错误编号 */
  mistakes?: Record<string, MistakeMeaning>;
}

/** 一个知识点的资料。文字里的 {1/2} 表示竖着的分数 */
export interface NodeDoc {
  id: string;
  title: string;
  book: Book;
  /** 前置知识点的编号 */
  requires: string[];
  summary: string;
  example: string;
  keyPoints: string[];
  visual?: VisualSpec;
  quizzes: QuizSpec[];
}

/** 家长对知识点的改动，只含改过的字段；预置里没有这个编号时就是新建的知识点 */
export interface NodePatch {
  id: string;
  fields: Partial<Omit<NodeDoc, 'id'>>;
  hidden?: boolean;
}
