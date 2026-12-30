import type { Json } from './records.ts';

/** 学科。没写的都是数学：加学科以前的内容和记录都是数学的 */
export type Subject = 'math' | 'science' | 'english' | 'chinese';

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

/** 知识讲解里的一栏，如“是什么”“和什么有关” */
export interface LessonPart {
  title: string;
  text: string;
}

/** 一个英语单词或短语。写好英文和中文，就能自动出题 */
export interface Word {
  en: string;
  zh: string;
  /** 音标，不带两边的斜杠 */
  ipa?: string;
  /** 例句和它的意思 */
  example?: Sentence;
  /** 要会拼；没写的认识就行 */
  spell?: true;
  /** 补缺字母时补哪几个，如 rain 的 ai；没写的自动挑 */
  gap?: string;
}

/** 一句英语和它的意思 */
export interface Sentence {
  en: string;
  zh: string;
}

/** 一个要会写的汉字。写好读音和带它的词，就能自动出题 */
export interface Hanzi {
  char: string;
  pinyin: string;
  /** 带这个字的词，题目里把这个字换成拼音 */
  word: string;
  /** 形近、音近、容易写错的字，做“选对的字”的错误选项 */
  near: string[];
  /** 怎么记，写错时也给孩子看 */
  tip?: string;
}

/** 一个词语或成语。写好意思，就能自动出题 */
export interface Phrase {
  text: string;
  pinyin: string;
  means: string;
  /** 近义词，只写一个 */
  near?: string;
  /** 反义词，只写一个 */
  against?: string;
}

/** 要背的一句，带句末的标点 */
export interface ReciteLine {
  text: string;
  /** 从这一句起是新的一则或一段，写它叫什么，如“《论语》”。上下句和排顺序不跨过它 */
  part?: string;
  /** 这一句的意思 */
  means: string;
  /** 挖空时优先挖的字，要是这一句里连着的几个 */
  gap?: string;
  /** 和这一句里的字容易混的字，混在字块里 */
  near?: string;
}

/** 要背的一首诗或一段话 */
export interface Recite {
  title: string;
  /** 朝代和作者，如“宋　陆游” */
  author: string;
  lines: ReciteLine[];
}

/** 一个知识点的资料。文字里的 {1/2} 表示竖着的分数 */
export interface NodeDoc {
  id: string;
  /** 没写是数学 */
  subject?: Subject;
  title: string;
  book: Book;
  /** 前置知识点的编号 */
  requires: string[];
  summary: string;
  example: string;
  /** 例题的图，题图的编号 */
  exampleFigure?: string;
  /** 知识讲解：一栏一栏讲清楚。没写的不显示 */
  lesson?: LessonPart[];
  /** 学会了就能做到的几件事 */
  keyPoints: string[];
  /** 讲一讲之前给孩子的关键词；没写的从说明里认 */
  keywords?: string[];
  /** 讲完以后看的参考讲解；没写的用说明和例题拼 */
  telling?: string;
  visual?: VisualSpec;
  /** “动手”打开哪个操作台，写成“页面/操作台”；空的表示不用 */
  lab?: string;
  quizzes: QuizSpec[];
  /** 英语的单词表：学的时候是单词卡，练的时候自动出题 */
  words?: Word[];
  /** 英语的句子：点一下就读，练的时候自动出题 */
  sentences?: Sentence[];
  /** 英语的短文，一句一条。只用来读，不自动出题 */
  passage?: Sentence[];
  /** 语文的词语：学的时候是词语卡，练的时候自动出题 */
  phrases?: Phrase[];
  /** 语文要会写的字：学的时候是字卡，练的时候自动出题 */
  chars?: Hanzi[];
  /** 语文要背的：学的时候看原文和意思，练的时候自动出题 */
  recite?: Recite;
  /** 小表格，第一行是标题 */
  table?: string[][];
  /** 自带的题。家长不能改，可以不用 */
  given?: GivenQuestion[];
  /** 家长不用的自带的题，写它们的编号 */
  dropped?: string[];
  /** 同一册里的先后，小的在前。预置的不写，按资料里的顺序 */
  order?: number;
}

/** 一道自己出的题。固定的选择题，或者数字会变的“变数题” */
export interface OwnQuestion {
  prompt: string;
  answer: string;
  /** 空的表示自动配错误答案，只有答案是数字、对错这几种时才行 */
  wrong: string[];
  /** 选错时给孩子看的一句提示 */
  hint?: string;
  /** 数字范围，如“a=2~9；b=2~9；a>b”。有它就是变数题：文字里 [a+b] 这样的方括号每次换成新的数 */
  vars?: string;
  /** 孩子自己填答案，不给选项 */
  fill?: boolean;
  /** 要听的英语，页面上不写出来；只有自带的题有 */
  say?: string;
  /** 做这道题要读的英语短文；只有自带的题有 */
  passage?: string;
  /** 题目的图，题图的编号；只有自带的题有 */
  figure?: string;
  /** 选项是图时每个选项的图：先是正确答案的，再是错误答案的 */
  figures?: string[];
}

/** 数会变的自带的题，比自己写的多几项：题里的图、分情况的答案、得数写成最简分数 */
export interface VariedQuestion extends OwnQuestion {
  visual?: VisualSpec;
  cases?: AnswerCase[];
  lowest?: boolean;
  /** 原题留着，这一道另外加 */
  extra?: boolean;
}

/** 一道自带的题 */
export interface GivenQuestion extends Omit<VariedQuestion, 'extra'> {
  id: string;
  /** 换成会变的数以前，原来的写法 */
  was?: { prompt: string; answer: string };
}

/** 自带的题里能换数的，换成每次都变的写法；编号不变，另外加的编号后面带 v */
export function withVaried(questions: readonly GivenQuestion[], varied: Readonly<Record<string, VariedQuestion>>): GivenQuestion[] {
  return questions.flatMap((question): GivenQuestion[] => {
    const found = varied[question.id];
    if (!found) return [question];
    const { extra, ...rest } = found;
    const { id, prompt, answer } = question;
    return extra ? [question, { ...rest, id: `${id}v` }] : [{ ...rest, id, was: { prompt, answer } }];
  });
}

/** 存着的一道自己出的题 */
export interface QuestionDoc extends OwnQuestion {
  id: string;
  node: string;
  order: number;
}

/** 模板里会变的一个数。用到知识点时可以换成别的范围 */
export interface TemplateNumber {
  /** 题目里写成 [a]。改模板时不换，知识点按它记自己的范围 */
  letter: string;
  /** 公式里的名字，如“速度”；别的模板可以空着 */
  label: string;
  unit: string;
  min: number;
  max: number;
  /** 几位小数，0 是整数 */
  places: number;
}

/** 分情况的答案：符合 when（写法和 rules 一样）时答 answer */
export interface AnswerCase {
  when: string;
  answer: string;
}

/** 有会变的数的模板都有的几项 */
interface Changing {
  numbers: TemplateNumber[];
  /** 几个数还要满足的条件 */
  rules: string;
  visual: VisualSpec | null;
  /** 孩子自己填答案，不给选项 */
  fill: boolean;
  /** 答案里算出来的数不是整数时，写成最简分数 */
  lowest: boolean;
  /** 可以出现负数 */
  negative: boolean;
}

export type TemplateBody =
  /** 写一道题，数字每次都变；可以配图，图上的数也能写算式。cases 从上往下看，都不符合时答 answer，answer 空着就不出这样的题 */
  | ({ kind: 'number'; prompt: string; answer: string; cases: AnswerCase[]; wrong: string[]; hint: string } & Changing)
  /** 写一个公式，每个量都能考；unit 是等号左边那个量的单位 */
  | ({ kind: 'formula'; formula: string; unit: string } & Changing)
  /** 两栏对照表。ask 里的 [左]、back 里的 [右] 换成表里的内容；back 空着就不反过来问 */
  | { kind: 'pairs'; pairs: { left: string; right: string }[]; ask: string; back: string };

/** 家长自己做的模板 */
export interface TemplateInput {
  name: string;
  body: TemplateBody;
  /** 用它新建知识点时，卡片上先写好的 */
  card: { summary: string; keyPoints: string[] };
}
export interface TemplateDoc extends TemplateInput {
  id: string;
  order: number;
}

/** 知识点的 quizzes 里引用自己做的模板时用的编号，和自带的分开 */
export const ownTemplate = (id: string): string => `own:${id}`;

/** 家长对知识点的改动，只含改过的字段；预置里没有这个编号时就是新建的知识点 */
export interface NodePatch {
  id: string;
  fields: Partial<Omit<NodeDoc, 'id'>>;
  hidden?: boolean;
  /** 它就是自带的哪个知识点；名字和册别都没改过的可以不写 */
  of?: string;
}
