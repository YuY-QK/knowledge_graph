import type { VisualTemplate } from '../types.ts';
import { dots } from './dots.ts';
import { fractionBars } from './fraction-bars.ts';
import { fractionCircle } from './fraction-circle.ts';
import { tenFrame } from './ten-frame.ts';
import { tensAndOnes } from './tens-and-ones.ts';

const all: VisualTemplate[] = [dots, tenFrame, tensAndOnes, fractionCircle, fractionBars];

/** 按编号查插图 */
export const visualTemplates: ReadonlyMap<string, VisualTemplate> = new Map(all.map((t) => [t.id, t]));
