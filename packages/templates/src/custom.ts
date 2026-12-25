// 家长自己做的模板：把存着的资料变成和自带题型一样的东西，出题、换范围、检查都走同一条路
import type { Question, Random, TemplateBody, TemplateDoc, TemplateInput, TemplateNumber, VisualSpec } from '@kg/core';
import { validate } from './draw.ts';
import { FormulaError, halfWidth, readEquation } from './formula.ts';
import { answerable, fillProblem } from './fill.ts';
import { valueKey } from './fraction.ts';
import { ownQuestion, writingProblem } from './own.ts';
import { list, range } from './params.ts';
import { quizTemplates } from './quiz/index.ts';
import { pick, shuffle } from './random.ts';
import type { Params, ParamSpec, QuizTemplate } from './types.ts';
import { bare, prepareVaried, readText, readVisual, type VariedInput } from './varied.ts';
import { visualTemplates } from './visual/index.ts';

/** 一种问法。numbers 是换过范围的数 */
interface Ask {
  key: string;
  label: string;
  prepare(numbers: readonly TemplateNumber[]): (random: Random) => Question;
}

const MAX = 1_000_000;

const letters = (text: string) => new Set(halfWidth(text).match(/[a-z]/g) ?? []);
const inBrackets = (text: string) => [...text.matchAll(/[[【]([^[\]【】]*)[\]】]/g)].map((match) => match[1]!).join(' ');
const inVisual = (visual: VisualSpec | null) => {
  if (!visual) return '';
  const { type, ...rest } = visual;
  const params = visualTemplates.get(type)?.params ?? [];
  return params.map(({ key, kind }) => (kind === 'number' && typeof rest[key] === 'string' ? rest[key] : '')).join(' ');
};

/** 题目里用到的字母，按出现的先后。边写边列出要填范围的数 */
export function usedLetters({ prompt, answer, cases, wrong, hint, visual }: Pick<Extract<TemplateBody, { kind: 'number' }>, 'prompt' | 'answer' | 'cases' | 'wrong' | 'hint' | 'visual'>): string[] {
  const written = [prompt, ...cases.map((one) => one.answer), answer, ...wrong, hint].join(' ');
  return [...letters([inBrackets(written), inVisual(visual), ...cases.map(({ when }) => when)].join(' '))];
}

/** 公式里的几个量；还没写对时说明原因 */
export function formulaNames(source: string): { ok: true; result: string; names: string[] } | { ok: false; message: string } {
  return guard(() => {
    const { result, names } = readEquation(source);
    return { ok: true, result, names };
  });
}

function guard<T>(run: () => T): T | { ok: false; message: string } {
  try {
    return run();
  } catch (error) {
    if (error instanceof FormulaError) return { ok: false, message: error.message };
    throw error;
  }
}

const vars = (numbers: readonly TemplateNumber[], rules: string) =>
  [...numbers.map(({ letter, min, max, places }) => `${letter}=${min.toFixed(places)}~${max.toFixed(places)}`), rules.trim()].filter(Boolean).join('；');

function varied(own: VariedInput) {
  const made = prepareVaried(own);
  if (!made.ok) throw new FormulaError(made.message);
  return made.make;
}

function numberAsks(body: Extract<TemplateBody, { kind: 'number' }>): Ask[] {
  const known = body.numbers.map(({ letter }) => letter);
  // 只写了算式、忘了方括号的，替他加上
  const wrap = (text: string) => (bare(text) && [...letters(text)].every((letter) => known.includes(letter)) ? `[${text.trim()}]` : text);
  const cases = body.cases.map(({ when, answer }) => ({ when, answer: wrap(answer) }));
  const prepare = (numbers: readonly TemplateNumber[]) => {
    const { lowest, negative, visual: picture } = body;
    const own: VariedInput = {
      prompt: body.prompt, answer: wrap(body.answer), wrong: body.wrong.map(wrap), cases, lowest, negative, visual: picture,
      ...(body.hint && { hint: body.hint }), ...(numbers.length && { vars: vars(numbers, body.rules) }),
    };
    if (cases.length) {
      if (!own.prompt.trim()) throw new FormulaError('请写题目');
      const half = cases.findIndex(({ when, answer }) => !when.trim() || !answer.trim());
      if (half >= 0) throw new FormulaError(`第 ${half + 1} 种情况还没写完`);
      if (!numbers.length) throw new FormulaError('分情况的答案，题目里要有会变的数，比如写成 [a]');
    }
    if (numbers.length && !letters(`${inBrackets(own.prompt)} ${inVisual(body.visual)}`).size) {
      throw new FormulaError(`${body.visual ? '题目和图上' : '题目里'}还没有会变的数，孩子算不出答案。把题目里的数写成 [${numbers[0]!.letter}]${body.visual ? '，或者让图上的数每次都变' : ''}`);
    }
    const problem = cases.length ? null : writingProblem(own);
    if (problem) throw new FormulaError(problem);
    if (numbers.length) return varied(own);
    if (lowest) own.answer = readText(own.answer, new Set(), { fraction: 'always', signed: true })(new Map()) ?? own.answer;
    const fixed = (random: Random): Question => ({ ...ownQuestion(own, random), ...(lowest && { lowest }) });
    if (!body.visual) return fixed;
    const visual = readVisual(body.visual, new Set())(new Map());
    if (typeof visual === 'string') throw new FormulaError(`图画不出来：${visual}`);
    return (random: Random) => ({ ...fixed(random), visual });
  };
  return [{ key: 'ask', label: '', prepare }];
}

const canParse = (formula: string) => guard(() => (prepareVaried({ prompt: '[x]', answer: `[${formula}]`, wrong: [], vars: 'x=1' }), true)) === true;

function formulaAsks(body: Extract<TemplateBody, { kind: 'formula' }>): Ask[] {
  const { lowest, negative } = body;
  const equation = readEquation(body.formula);
  const numberOf = (name: string) => {
    const found = body.numbers.find(({ label }) => label === name);
    if (!found) throw new FormulaError(`给“${name}”填上范围`);
    return found;
  };
  const all = equation.names.map(numberOf);
  const right = halfWidth(equation.write((name) => numberOf(name).letter));
  // 条件里也可以直接写量的名字，如“速度>时间”；长的名字先认
  const names = equation.names.toSorted((a, b) => b.length - a.length);
  const rules = body.rules.replace(new RegExp(`的倍数|${names.join('|')}`, 'g'), (word) => (names.includes(word) ? numberOf(word).letter : word));
  // 字母和汉字之间空一格
  const named = (label: string) => (/[a-z\d]$/i.test(label) ? `${label} 是` : `${label}是`);
  const say = (label: string, value: string, unit: string) => `${named(label)} ${value}${unit && ` ${unit}`}`;
  const given = (one: TemplateNumber) => say(one.label, `[${one.letter}]`, one.unit);
  const ask = (label: string, unit: string) => `${named(label)}多少${unit}？`;
  const hint = `公式：${body.formula.trim()}`;

  // 常见的错：漏掉固定的数（忘了除以 2），把乘看成加
  const slips = [right.replace(/[*/]\d+(\.\d+)?|\d+(\.\d+)?\*/, ''), right.includes('*') ? right.replace(/\*/g, '+') : right.replace(/\//g, '*')]
    .filter((text, i, both) => text && text !== right && both.indexOf(text) === i && canParse(text))
    .map((text) => `[${text}]`);
  const forward: Ask = {
    key: 'result', label: `求${equation.result}`,
    prepare: (numbers) => varied({ prompt: [...numbers.map(given), ask(equation.result, body.unit)].join('，'), answer: `[${right}]`, wrong: slips, hint, vars: vars(numbers, rules), lowest, negative, visual: body.visual }),
  };
  // 反过来求：这个量只出现一次、没有取余这类算法，得数才只有一个。乘 0 这样换个数得数不变的，用条件排除
  const back = all.filter(({ letter }) => right.split(letter).length === 2 && !/[\u4e00-\u9fff]/.test(right)).map((one): Ask => ({
    key: one.letter, label: `求${one.label}`,
    prepare: (numbers) => {
      const others = numbers.filter(({ letter }) => letter !== one.letter);
      const rule = `${right.replace(one.letter, `(${one.letter}+1)`)}!=${right}`;
      const prompt = [say(equation.result, `[${right}]`, body.unit), ...others.map(given), ask(one.label, one.unit)].join('，');
      // 反过来求时不配图，免得把答案画出来
      return varied({ prompt, answer: `[${one.letter}]`, wrong: [], hint, vars: vars(numbers, [rule, rules.trim()].filter(Boolean).join('；')), lowest, negative });
    },
  }));
  return [forward, ...back];
}

function pairAsks(body: Extract<TemplateBody, { kind: 'pairs' }>): Ask[] {
  const pairs = body.pairs.map(({ left, right }) => ({ left: left.trim(), right: right.trim() }));
  const half = pairs.findIndex(({ left, right }) => !left || !right);
  if (half >= 0) throw new FormulaError(`表里第 ${half + 1} 行还没填完`);
  type Side = 'left' | 'right';
  const make = (key: string, text: string, mark: string, from: Side, to: Side): Ask => ({
    key, label: text.trim(),
    prepare() {
      if (!text.includes(mark)) throw new FormulaError(`问题里要有 ${mark}，出题时换成表里的内容`);
      if (new Set(pairs.map((pair) => valueKey(pair[to]))).size < 2) throw new FormulaError('表里至少要有两行，选项才配得出来');
      const usable = pairs.map((pair) => {
        const right = new Set(pairs.filter((other) => other[from] === pair[from]).map((other) => valueKey(other[to])));
        const seen = new Set<string>();
        const wrong = pairs.filter((other) => !right.has(valueKey(other[to])) && !seen.has(valueKey(other[to])) && seen.add(valueKey(other[to])));
        return { pair, wrong };
      }).filter(({ wrong }) => wrong.length > 0);
      if (usable.length === 0) throw new FormulaError('选项都一样，出不了题');
      return (random) => {
        const { pair, wrong } = pick(random, usable);
        const options = [
          { value: pair[to], correct: true },
          ...shuffle(random, wrong).slice(0, 3).map((other) => ({ value: other[to], correct: false, hint: `“${other[to]}”和“${other[from]}”是一对` })),
        ];
        return { prompt: text.trim().replaceAll(mark, pair[from]), options: shuffle(random, options) };
      };
    },
  });
  return [make('ask', body.ask, '[左]', 'left', 'right'), ...(body.back.trim() ? [make('back', body.back, '[右]', 'right', 'left')] : [])];
}

function compile(doc: TemplateDoc): QuizTemplate {
  const { body } = doc;
  const asks = body.kind === 'number' ? numberAsks(body) : body.kind === 'formula' ? formulaAsks(body) : pairAsks(body);
  const numbers = body.kind === 'pairs' ? [] : body.kind === 'formula' ? readEquation(body.formula).names.map((name) => body.numbers.find(({ label }) => label === name)!) : body.numbers;
  const params: ParamSpec[] = numbers.map((one) => ({
    key: one.letter, kind: 'range', min: body.kind !== 'pairs' && (body.negative || one.min < 0) ? -MAX : 0, max: MAX, places: one.places, default: [one.min, one.max],
    label: one.label ? `${one.label}${one.unit && `（${one.unit}）`}` : `[${one.letter}]`,
  }));
  if (asks.length > 1) params.push({ key: 'ask', label: '问什么', kind: 'multi', options: asks.map(({ key, label }) => ({ value: key, label })), default: asks.map(({ key }) => key) });

  const ready = new Map<string, ((random: Random) => Question)[]>();
  const prepare = (given: Params) => {
    const key = JSON.stringify(given);
    let found = ready.get(key);
    if (!found) {
      const changed = numbers.map((one) => {
        const [min, max] = range(given, one.letter);
        return { ...one, min, max };
      });
      found = asks.filter((ask) => asks.length === 1 || list(given, 'ask').includes(ask.key)).map((ask) => ask.prepare(changed));
      ready.set(key, found);
    }
    return found;
  };
  const template: QuizTemplate = {
    id: doc.id, name: doc.name, description: '', params, mistakes: [],
    // 改过模板以后，知识点上可能还记着已经没有的数和问法
    tidy(given) {
      const kept = Object.entries(given ?? {}).filter(([key]) => params.some((spec) => spec.key === key));
      return Object.fromEntries(kept.flatMap(([key, value]) => {
        if (key !== 'ask' || !Array.isArray(value)) return [[key, value]];
        const still = value.filter((one) => asks.some((ask) => ask.key === one));
        return still.length ? [[key, still]] : [];
      }));
    },
    check(given) {
      const made = guard(() => prepare(given));
      return 'message' in made ? made.message : null;
    },
    generate: (given, random) => pick(random, prepare(given))(random),
  };
  if (body.kind === 'pairs') return template;
  // 答案里没有数的，不给“自己填”这一项
  const unfillable = body.kind === 'formula' ? null : [...body.cases.map(({ answer }) => answer), body.answer].map((answer) => (answer.trim() ? fillProblem(body.prompt, bare(answer) ? `[${answer}]` : answer) : null)).find(Boolean);
  if (unfillable && body.fill) throw new FormulaError(unfillable);
  return unfillable ? template : answerable(template, { start: body.fill });
}

export type Compiled = { ok: true; template: QuizTemplate } | { ok: false; message: string };

const compiled = new WeakMap<TemplateDoc, Compiled>();
export function compileTemplate(doc: TemplateDoc): Compiled {
  let found = compiled.get(doc);
  if (!found) {
    found = guard((): Compiled => ({ ok: true, template: compile(doc) }));
    compiled.set(doc, found);
  }
  return found;
}

/** 按编号找：own: 开头的是自己做的，其余是自带的 */
export function findTemplate(id: string, own: readonly TemplateDoc[]): Compiled {
  const template = quizTemplates.get(id);
  if (template) return { ok: true, template };
  const doc = own.find((one) => id === `own:${one.id}`);
  if (!doc) return { ok: false, message: id.startsWith('own:') ? '有一个模板已经删掉了' : `不认识的题型：${id}` };
  const made = compileTemplate(doc);
  return made.ok ? made : { ok: false, message: `模板“${doc.name}”：${made.message}` };
}

/** 模板写得对不对，能不能出题 */
export function templateProblem(input: TemplateInput): string | null {
  const made = compileTemplate({ ...input, id: '', order: 0 });
  if (!made.ok) return made.message;
  const resolved = validate(made.template, {});
  return resolved.ok ? null : resolved.message;
}
