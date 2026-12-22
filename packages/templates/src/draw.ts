import type { VisualSpec } from '@kg/core';
import { resolveParams, type Resolved } from './params.ts';
import type { Drawing, Params, ParamSpec } from './types.ts';
import { visualTemplates } from './visual/index.ts';

/** 参数说明和组合条件一起检查 */
export function validate(template: { params: ParamSpec[]; check?(params: Params): string | null }, params: unknown): Resolved {
  const resolved = resolveParams(template.params, params);
  if (!resolved.ok) return resolved;
  const message = template.check?.(resolved.params);
  return message ? { ok: false, message } : resolved;
}

/** 画插图；编号不认识或参数不对时返回 null，页面就不显示图 */
export function drawVisual(spec: VisualSpec): Drawing | null {
  const { type, ...params } = spec;
  const template = visualTemplates.get(type);
  if (!template) return null;
  const resolved = validate(template, params);
  return resolved.ok ? template.draw(resolved.params) : null;
}
