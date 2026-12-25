import type { VisualSpec } from '@kg/core';
import { resolveParams, type Resolved } from './params.ts';
import type { Drawing, Params, QuizTemplate } from './types.ts';
import { visualTemplates } from './visual/index.ts';

/** 参数说明和组合条件一起检查 */
export function validate(template: Pick<QuizTemplate, 'params' | 'tidy' | 'check'>, params: unknown): Resolved {
  const resolved = resolveParams(template.params, template.tidy?.(params as Params) ?? params);
  if (!resolved.ok) return resolved;
  const message = template.check?.(resolved.params);
  return message ? { ok: false, message } : resolved;
}

export type DrawResult = { ok: true; drawing: Drawing } | { ok: false; message: string };

/** 画插图；编号不认识或参数不对时说明原因 */
export function drawVisual(spec: VisualSpec): DrawResult {
  const { type, ...params } = spec;
  const template = visualTemplates.get(type);
  if (!template) return { ok: false, message: `不认识的插图：${type}` };
  const resolved = validate(template, params);
  return resolved.ok ? { ok: true, drawing: template.draw(resolved.params) } : resolved;
}
