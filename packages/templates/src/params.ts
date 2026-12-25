import type { Json } from '@kg/core';
import type { Params, ParamSpec } from './types.ts';

export type Resolved = { ok: true; params: Params } | { ok: false; message: string };

/** 补上默认值，检查类型和范围；写了说明里没有的参数也算错 */
export function resolveParams(specs: readonly ParamSpec[], params: unknown): Resolved {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) return { ok: false, message: '参数应该是一组“名字：值”' };
  const given = params as Record<string, unknown>;
  const unknown = Object.keys(given).find((key) => !specs.some((spec) => spec.key === key));
  if (unknown !== undefined) return { ok: false, message: `没有“${unknown}”这一项参数` };
  const result: [string, Json][] = [];
  for (const spec of specs) {
    const value = Object.hasOwn(given, spec.key) && given[spec.key] !== undefined ? given[spec.key] : spec.default;
    const problem = valueProblem(spec, value);
    if (problem) return { ok: false, message: `“${spec.label}”${problem}` };
    // 数组另存一份，免得模板改到默认值或调用方的数据；多选里重复的只算一次
    const copy = spec.kind === 'multi' ? [...new Set(value as string[])] : spec.kind === 'range' ? [...(value as number[])] : value;
    result.push([spec.key, copy as Json]);
  }
  return { ok: true, params: Object.fromEntries(result) };
}

function valueProblem(spec: ParamSpec, value: unknown): string | null {
  const within = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
  const unit = 10 ** (spec.kind === 'range' ? (spec.places ?? 0) : 0);
  /** 小数乘 10 会有误差，差得极小的算整数 */
  const exact = (n: unknown) => typeof n === 'number' && Math.abs(n * unit - Math.round(n * unit)) < 1e-6 && n >= (spec as { min: number }).min && n <= (spec as { max: number }).max;
  switch (spec.kind) {
    case 'number':
      return within(value, spec.min, spec.max) ? null : `应该填 ${spec.min} 到 ${spec.max} 之间的整数`;
    case 'range':
      return Array.isArray(value) && value.length === 2 && value.every(exact) && value[0] <= value[1]
        ? null
        : `应该填两个 ${spec.min} 到 ${spec.max} 之间的${spec.places ? `数，最多 ${spec.places} 位小数` : '整数'}，前一个不大于后一个`;
    case 'toggle':
      return typeof value === 'boolean' ? null : '应该选开或关';
    case 'choice':
      return spec.options.some((option) => option.value === value) ? null : `应该选一个：${spec.options.map((o) => o.label).join('、')}`;
    case 'multi':
      return Array.isArray(value) && value.length > 0 && value.every((v) => spec.options.some((option) => option.value === v))
        ? null
        : `应该至少选一个：${spec.options.map((o) => o.label).join('、')}`;
  }
}

// 参数检查过以后，模板用这几个函数取值
export const num = (params: Params, key: string): number => params[key] as number;
export const str = (params: Params, key: string): string => params[key] as string;
export const flag = (params: Params, key: string): boolean => params[key] as boolean;
export const range = (params: Params, key: string): [number, number] => params[key] as [number, number];
export const list = (params: Params, key: string): string[] => params[key] as string[];

/** 选项列表：值和显示的文字相同，或者用 [值, 文字] */
export const options = (...items: (string | number | [string, string])[]) =>
  items.map((item) => (Array.isArray(item) ? { value: item[0], label: item[1] } : { value: String(item), label: String(item) }));
