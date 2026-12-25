import { answerable } from '../fill.ts';
import type { QuizTemplate } from '../types.ts';
import { algebra } from './algebra.ts';
import { area } from './area.ts';
import { chartQuiz } from './chart.ts';
import { classify } from './classify.ts';
import { compare } from './compare.ts';
import { compose } from './compose.ts';
import { countObjects } from './count-objects.ts';
import { decimalArithmetic } from './decimal-arithmetic.ts';
import { decimalLaws } from './decimal-laws.ts';
import { equalSharing } from './equal-sharing.ts';
import { factorMultiple } from './factor-multiple.ts';
import { fractionArithmetic } from './fraction-arithmetic.ts';
import { fractionConvert } from './fraction-convert.ts';
import { fractionPicture } from './fraction-picture.ts';
import { integerArithmetic } from './integer-arithmetic.ts';
import { money } from './money.ts';
import { placeValue } from './place-value.ts';
import { position } from './position.ts';
import { rounding } from './rounding.ts';
import { sequence } from './sequence.ts';
import { solid } from './solid.ts';
import { treePlanting } from './tree-planting.ts';
import { wordProblem } from './word-problem.ts';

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
  compare,
  placeValue,
  money,
  wordProblem,
  decimalArithmetic,
  decimalLaws,
  rounding,
  algebra,
  area,
  position,
  treePlanting,
  sequence,
  solid,
  chartQuiz,
];

/** 按编号查题型 */
export const quizTemplates: ReadonlyMap<string, QuizTemplate> = new Map(all.map((t) => [t.id, answerable(t)]));
