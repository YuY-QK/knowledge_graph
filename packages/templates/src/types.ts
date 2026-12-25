import type { Json, Question, Random, VisualSpec } from '@kg/core';

/** 参数说明：家长选题型时的表单、参数检查都由它生成 */
export type ParamSpec =
  /** places：可以有几位小数，不写就只能是整数 */
  | { key: string; label: string; kind: 'range'; min: number; max: number; places?: number; default: [number, number] }
  | { key: string; label: string; kind: 'number'; min: number; max: number; default: number }
  | { key: string; label: string; kind: 'choice'; options: { value: string; label: string }[]; default: string }
  | { key: string; label: string; kind: 'multi'; options: { value: string; label: string }[]; default: string[] }
  | { key: string; label: string; kind: 'toggle'; default: boolean };

export type Params = Record<string, Json>;

export interface QuizTemplate {
  /** 发布后不改，资料和家长的改动都引用它 */
  id: string;
  name: string;
  /** 给家长看的一句说明 */
  description: string;
  params: ParamSpec[];
  /** 这个题型会用到的常见错误 */
  mistakes: { id: string; label: string }[];
  /** 检查参数前先整理一下：去掉已经没有的项 */
  tidy?(params: Params): Params;
  /** 几个参数合起来不合理时，用一句中文说明；单个参数的范围由 ParamSpec 统一检查 */
  check?(params: Params): string | null;
  /** 参数已经检查过、补齐默认值。同样的参数和随机数，结果必须一样 */
  generate(params: Params, random: Random): Question;
}

/** 颜色只写用途，具体颜色由网页决定 */
export type Tone = 'primary' | 'accent' | 'empty' | 'line';

export type Shape =
  | { kind: 'circle'; x: number; y: number; r: number; tone: Tone }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; radius?: number; tone: Tone }
  | { kind: 'path'; d: string; tone: Tone }
  /** text 里可以有 {1/2} 形式的分数；align 是文字相对 x 的位置，y 是文字的垂直中心 */
  | { kind: 'text'; x: number; y: number; text: string; align: 'start' | 'middle' | 'end' };

export interface Drawing {
  width: number;
  height: number;
  /** 给读屏软件的说明 */
  label: string;
  shapes: Shape[];
}

export interface VisualTemplate {
  id: string;
  name: string;
  params: ParamSpec[];
  check?(params: Params): string | null;
  draw(params: Omit<VisualSpec, 'type'>): Drawing;
}
