import type { QuizTemplate } from '../types.ts';
import { classify } from './classify.ts';
import { compose } from './compose.ts';
import { countObjects } from './count-objects.ts';
import { equalSharing } from './equal-sharing.ts';
import { factorMultiple } from './factor-multiple.ts';
import { fractionArithmetic } from './fraction-arithmetic.ts';
import { fractionConvert } from './fraction-convert.ts';
import { fractionPicture } from './fraction-picture.ts';
import { integerArithmetic } from './integer-arithmetic.ts';

const all: QuizTemplate[] = [
  countObjects,
  compose,
  integerArithmetic,
  equalSharing,
  fractionPicture,
  fractionArithmetic,
  factorMultiple,
  fractionConvert,
  classify,
];

/** 按编号查题型 */
export const quizTemplates: ReadonlyMap<string, QuizTemplate> = new Map(all.map((t) => [t.id, t]));
