// 变数题：题目里写 [a]、[a+b]，每次换一组数
import type { AnswerCase, Json, OwnQuestion, Question, Random, VisualSpec } from '@kg/core';
import { drawVisual } from './draw.ts';
import { FormulaError, halfWidth, parseFormula, readNumber, writeFraction, writeNumber, type Formula, type Value, type Values } from './formula.ts';
import { valueKey } from './fraction.ts';
import { int, pick, shuffle } from './random.ts';
import { visualTemplates } from './visual/index.ts';
import { autoWrongs } from './wrongs.ts';

interface Range {
  name: string;
  /** 都乘了 scale，变成整数 */
  min: number;
  max: number;
  scale: number;
}
type Condition = (values: Values) => boolean;

/** 组合不多时逐个试，多了就随机试这么多次 */
const TRIES = 4000;

/** 按最外层的分隔符拆开，括号里的逗号不算 */
function split(text: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const c of text) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (depth === 0 && /[;,、\n]/.test(c)) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

const compare = (a: Value, b: Value) => a.n * b.d - b.n * a.d;
const TESTS: Record<string, (a: Value, b: Value) => boolean> = {
  '>=': (a, b) => compare(a, b) >= 0,
  '<=': (a, b) => compare(a, b) <= 0,
  '!=': (a, b) => compare(a, b) !== 0,
  '>': (a, b) => compare(a, b) > 0,
  '<': (a, b) => compare(a, b) < 0,
  '=': (a, b) => compare(a, b) === 0,
};

function readCondition(text: string, names: Set<string>): Condition {
  const multiple = /^([^不]+)(不?)是(.+)的倍数$/.exec(text);
  if (multiple) {
    const [a, b] = [parseFormula(multiple[1]!, names), parseFormula(multiple[3]!, names)];
    return (values) => {
      const [x, y] = [a(values), b(values)];
      return x !== null && y !== null && y.n !== 0 && ((x.n * y.d) % (x.d * y.n) === 0) === !multiple[2];
    };
  }
  const found = /^(.+?)(>=|<=|!=|>|<|=)(.+)$/.exec(text);
  if (!found) throw new FormulaError(`看不懂“${text}”。范围写成 a=2~9，条件写成 a>b`);
  const [a, b] = [parseFormula(found[1]!, names), parseFormula(found[3]!, names)];
  const test = TESTS[found[2]!]!;
  return (values) => {
    const [x, y] = [a(values), b(values)];
    return x !== null && y !== null && test(x, y);
  };
}

const readConditions = (text: string, names: Set<string>) => split(halfWidth(text)).map((part) => readCondition(part, names));

function readVars(vars: string): { ranges: Range[]; conditions: Condition[] } {
  const ranges: Range[] = [];
  const conditions: Condition[] = [];
  const used = new Set<string>();
  for (const part of split(vars.split('\n').map(halfWidth).join('\n'))) {
    const range = /^([a-z])[=:](-?\d+(?:\.\d+)?)(?:(?:~|-|到|至)(-?\d+(?:\.\d+)?))?$/.exec(part);
    if (!range) {
      conditions.push(readCondition(part, used));
      continue;
    }
    const [, name = '', from = '', to = from] = range;
    if (ranges.some((one) => one.name === name)) throw new FormulaError(`${name} 的范围写了两次`);
    const places = Math.max(...[from, to].map((text) => text.split('.')[1]?.length ?? 0));
    const scale = 10 ** places;
    const [min, max] = [from, to].map((text) => Math.round(Number(text) * scale)) as [number, number];
    if (min > max) throw new FormulaError(`${name} 的范围前一个数要不大于后一个数`);
    ranges.push({ name, min, max, scale });
  }
  if (ranges.length === 0) throw new FormulaError('要写出每个字母的范围，如 a=2~9');
  requireRanges(used, ranges);
  return { ranges, conditions };
}

function requireRanges(names: ReadonlySet<string>, ranges: readonly Range[]): void {
  const missing = [...names].filter((name) => !ranges.some((range) => range.name === name));
  if (missing.length) throw new FormulaError(`“数字范围”里没有写 ${missing.join('、')} 的范围`);
}

/** 得数怎么写 */
interface Style {
  /** 可以是负数 */
  signed?: boolean;
  /** 写成最简分数：always 不是整数就写，needed 除不尽才写 */
  fraction?: 'always' | 'needed' | undefined;
  /** 出不了题时，记下是因为什么 */
  why?: Set<Trouble>;
}

/** 得数写不出来的原因。模板里勾一下就行，表格里写的题没有地方勾 */
type Trouble = '负' | '除不尽';
const TROUBLES: Record<Trouble, { template: string; plain: string }> = {
  负: { template: '得数是负数，要勾上“可以出现负数”', plain: '得数是负数，请换个范围，或者改成做一个模板' },
  除不尽: { template: '得数除不尽，可以勾上“得数写成最简分数”', plain: '得数除不尽，请换个范围，或者改成做一个模板' },
};

/** 文字里的 [算式] 换成得数，其余照原样。算不出、不许是负数却是负数、写不出来时返回 null */
type Fill = (values: Values) => string | null;

/** 分数的负号写在分数线前面；加减乘除后面的负数加括号 */
const tidySigns = (text: string): string =>
  text
    .replace(/\{(−?)(\d+(?:\.\d+)?)\/(−?)(\d+(?:\.\d+)?)\}/g, (_, a: string, top: string, b: string, bottom: string) => `${a === b ? '' : '−'}{${top}/${bottom}}`)
    .replace(/([+＋\-－−×÷*·]\s*)(−(?:\d+(?:\.\d+)?|\{\d+\/\d+\}))/g, '$1($2)')
    .replace(/(−\d+(?:\.\d+)?)(?=[²³])/g, '($1)');

export function readText(source: string, names: Set<string>, { signed = false, fraction, why }: Style = {}): Fill {
  const text = source.replace(/【/g, '[').replace(/】/g, ']');
  // 要约分时，上下两格合成一个算式一起算
  const whole = fraction === 'always'
    ? text.replace(/\{(\[[^[\]]*\]|\d+)\/(\[[^[\]]*\]|\d+)\}/g, (_, top: string, bottom: string) => `[${[top, bottom].map((part) => `(${part.replace(/[[\]]/g, '')})`).join('/')}]`)
    : text;
  const parts: (string | Formula)[] = whole
    .split(/\[([^[\]]*)\]/)
    .map((part, i) => (i % 2 ? parseFormula(part, names) : part));
  return (values) => {
    let result = '';
    for (const part of parts) {
      if (typeof part === 'string') {
        result += part;
        continue;
      }
      const found = part(values);
      if (found && found.n < 0 && !signed) {
        why?.add('负');
        return null;
      }
      const written = found && ((fraction === 'always' ? null : writeNumber(found)) ?? (fraction ? writeFraction(found) : null));
      if (!written) {
        if (found) why?.add('除不尽');
        return null;
      }
      result += written;
    }
    if (signed) result = tidySigns(result);
    // 分数的分母不能是 0
    return /\/0\}/.test(result) ? null : result;
  };
}

/** 图上的数可以写算式。算不出、画不出来时返回原因 */
export function readVisual({ type, ...rest }: VisualSpec, names: Set<string>): (values: Values) => VisualSpec | string {
  const template = visualTemplates.get(type);
  if (!template) throw new FormulaError(`不认识的插图：${type}`);
  const parts = Object.entries(rest).flatMap(([key, value]): [string, Json | Formula][] => {
    const param = template.params.find((one) => one.key === key);
    if (param?.kind !== 'number' || typeof value === 'number') return param ? [[key, value]] : [];
    if (typeof value !== 'string' || !value.trim()) throw new FormulaError(`图上的“${param.label}”要填一个数，或者 a 这样的字母`);
    return [[key, parseFormula(value, names)]];
  });
  return (values) => {
    const spec: VisualSpec = { type };
    for (const [key, part] of parts) {
      if (typeof part !== 'function') {
        spec[key] = part;
        continue;
      }
      const found = part(values);
      if (found === null || found.d !== 1) return '图上的数要是整数';
      spec[key] = found.n;
    }
    const drawn = drawVisual(spec);
    return drawn.ok ? spec : drawn.message;
  };
}

/** 像 a+b 这样忘了写方括号的 */
export const bare = (text: string) => !/[[【]/.test(text) && /^[\da-z+\-*/().²³π]*$/.test(halfWidth(text)) && /[a-z]/.test(halfWidth(text));

export type Varied = { ok: true; make: (random: Random) => Question } | { ok: false; message: string };

/** 模板比自己写的变数题多出来的几项 */
export interface VariedInput extends OwnQuestion {
  visual?: VisualSpec | null;
  /** 分情况的答案，从上往下看；都不符合时用 answer，answer 空着就不出 */
  cases?: readonly AnswerCase[];
  lowest?: boolean;
  negative?: boolean;
}

/** 检查一道变数题，能出题就返回出题的函数 */
export function prepareVaried(own: VariedInput): Varied {
  try {
    const { ranges, conditions } = readVars(own.vars ?? '');
    const { cases = [], lowest = false } = own;
    const signed = own.negative || ranges.some(({ min }) => min < 0);
    const why = new Set<Trouble>();
    const place = own.negative === undefined ? 'plain' : 'template';
    for (const text of [own.answer, ...own.wrong, ...cases.map((one) => one.answer)]) if (bare(text)) throw new FormulaError(`“${text.trim()}”要放进方括号里才会算，写成 [${text.trim()}]`);
    const names = new Set<string>();
    const prompt = readText(own.prompt.trim(), names, { signed, why, fraction: lowest ? 'needed' : undefined });
    const visual = own.visual ? readVisual(own.visual, names) : null;
    if (names.size === 0) throw new FormulaError('写了数字范围，题目里就要用上，比如把 9 写成 [a]');
    const style: Style = { signed, fraction: lowest ? 'always' : undefined };
    const answers = [
      ...cases.map(({ when, answer }) => ({ when: readConditions(when, names), write: readText(answer.trim(), names, { ...style, why }) })),
      { when: [], write: own.answer.trim() ? readText(own.answer.trim(), names, { ...style, why }) : () => null },
    ];
    const wrong = own.wrong.map((text) => readText(text.trim(), names, style));
    const hint = readText(own.hint?.trim() ?? '', names, style);
    requireRanges(names, ranges);

    let undrawn = '';
    const attempt = (values: Values) => {
      if (!conditions.every((test) => test(values))) return null;
      const at = answers.findIndex(({ when }) => when.every((test) => test(values)));
      const [question, right] = [prompt(values), answers[at]!.write(values)];
      if (question === null || right === null) return null;
      const picture = visual?.(values);
      if (typeof picture !== 'string') return { question, right, at, values, picture };
      undrawn = picture;
      return null;
    };
    const value = ({ scale }: Range, n: number): Value => readNumber((n / scale).toFixed(Math.log10(scale)));
    const total = ranges.reduce((count, range) => count * (range.max - range.min + 1), 1);
    const nth = (index: number): Values => {
      let rest = index;
      return new Map(ranges.map((range) => {
        const size = range.max - range.min + 1;
        const n = range.min + (rest % size);
        rest = Math.floor(rest / size);
        return [range.name, value(range, n)];
      }));
    };
    type Attempt = NonNullable<ReturnType<typeof attempt>>;
    // 组合少：全部找出来随机挑；组合多：均匀地抽一些看看有没有
    const found: Attempt[] = [];
    const step = total <= TRIES ? 1 : total / TRIES;
    for (let i = 0; i < total; i += step) {
      const one = attempt(nth(Math.floor(i)));
      if (one) found.push(one);
    }
    if (found.length === 0 && undrawn) throw new FormulaError(`图画不出来：${undrawn}`);
    if (found.length === 0) throw new FormulaError(`这些范围里一道题也出不了：${[...why].map((one) => TROUBLES[one][place]).join('；') || '没有符合条件的数'}`);

    // 每种情况出的一样多，“相等”这样少见的也常考到
    const groups = answers.map((_, at) => found.filter((one) => one.at === at)).filter((group) => group.length > 0);
    const draw = (random: Random): Attempt => {
      const group = groups.length > 1 ? pick(random, groups) : found;
      if (step > 1) {
        for (let i = 0; i < 200; i++) {
          const one = attempt(nth(int(random, 0, total - 1)));
          if (one && (group === found || one.at === group[0]!.at)) return one;
        }
      }
      return pick(random, group);
    };
    const wrongsOf = ({ right, at, values }: Attempt, random: Random): string[] => {
      const taken = new Set([valueKey(right)]);
      // 别的情况的答案就是最像的错误答案
      const others = answers.filter((_, i) => i !== at).map(({ write }) => write);
      const given = [...wrong, ...others].map((fill) => fill(values)).filter((text): text is string => text !== null && !taken.has(valueKey(text)) && Boolean(taken.add(valueKey(text))));
      const more = given.length < 3 ? (autoWrongs(right, random, signed) ?? []) : [];
      return [...given, ...more.filter((text) => !taken.has(valueKey(text)))].slice(0, 3);
    };
    // 均匀地试一些：错误答案每次都要配得出来
    const every = Math.ceil(found.length / 60);
    const sample = found.find((one, i) => i % every === 0 && wrongsOf(one, () => 0.5).length === 0);
    if (sample) throw new FormulaError(`答案是“${sample.right}”时配不出错误答案，${cases.length ? '再加一种情况' : '请自己写 1 到 3 个'}`);
    return {
      ok: true,
      make(random) {
        const one = draw(random);
        const tip = hint(one.values);
        const options = [
          { value: one.right, correct: true },
          ...wrongsOf(one, random).map((text) => ({ value: text, correct: false })),
        ];
        return {
          prompt: one.question, ...(one.picture && { visual: one.picture }), options: shuffle(random, options),
          ...(tip && { hint: tip }), ...(signed && { signed }), ...(lowest && { lowest }),
        };
      },
    };
  } catch (error) {
    if (error instanceof FormulaError) return { ok: false, message: error.message };
    throw error;
  }
}
