import type { Question, Random } from '@kg/core';
import type { Params } from '../../types.ts';

/** 概念辨析里的一个概念 */
export interface Concept {
  label: string;
  make(params: Params, random: Random): Question;
}
