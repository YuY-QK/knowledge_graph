import type { VisualTemplate } from '../types.ts';
import { angle } from './angle.ts';
import { chart } from './chart.ts';
import { clock } from './clock.ts';
import { dots } from './dots.ts';
import { fractionBars } from './fraction-bars.ts';
import { fractionCircle } from './fraction-circle.ts';
import { grid } from './grid.ts';
import { moneyPicture } from './money.ts';
import { numberLine } from './number-line.ts';
import { planeShape } from './plane-shape.ts';
import { roundShape } from './round-shape.ts';
import { segments } from './segments.ts';
import { shapeSet } from './shape-set.ts';
import { solidShape } from './solid-shape.ts';
import { tenFrame } from './ten-frame.ts';
import { tensAndOnes } from './tens-and-ones.ts';

const all: VisualTemplate[] = [dots, tenFrame, tensAndOnes, fractionCircle, fractionBars, planeShape, shapeSet, moneyPicture, grid, solidShape, chart, clock, numberLine, angle, roundShape, segments];

/** 按编号查插图 */
export const visualTemplates: ReadonlyMap<string, VisualTemplate> = new Map(all.map((t) => [t.id, t]));
