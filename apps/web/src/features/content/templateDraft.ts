// 编辑模板时表单里的样子，和存起来的格式互相换
import type { TemplateBody, TemplateDoc, TemplateInput, TemplateNumber, VisualSpec } from '@kg/core';
import { compileTemplate, formulaNames, generateQuestions, plainFractions, templateProblem, tidyFractions, usedLetters } from '@kg/templates';

/** 图形题存的时候和数字题是一种，只是有图 */
export type Category = 'number' | 'formula' | 'figure' | 'pairs';

export const CATEGORIES: { value: Category; name: string; about: string; example: string }[] = [
  { value: 'number', name: '数字', about: '写一道题，里面的数每次都变', example: '[a] + [b] = ？' },
  { value: 'formula', name: '公式', about: '写下公式，里面的每个量都能考', example: '路程 = 速度 × 时间' },
  { value: 'figure', name: '图形', about: '选一种图，图上的数每次都变', example: '看图求面积、认钟面、读统计图' },
  { value: 'pairs', name: '对照', about: '列一张两栏的表，看一栏选另一栏', example: '三角形 — 3 条边' },
];

export const categoryOf = (body: TemplateBody): Category => (body.kind === 'number' && body.visual ? 'figure' : body.kind);

/** 一个会变的数在表单里的样子；from、to 是正打着的字 */
export interface NumberRow {
  letter: string;
  label: string;
  unit: string;
  from: string;
  to: string;
}

export interface TemplateDraft {
  category: Category;
  name: string;
  prompt: string;
  answer: string;
  wrong: [string, string, string];
  hint: string;
  numbers: NumberRow[];
  rules: string;
  visual: VisualSpec | null;
  formula: string;
  unit: string;
  pairs: { left: string; right: string }[];
  ask: string;
  back: string;
  summary: string;
  keyPoints: string;
}

const EMPTY: Omit<TemplateDraft, 'category'> = {
  name: '', prompt: '', answer: '', wrong: ['', '', ''], hint: '', numbers: [], rules: '', visual: null, formula: '', unit: '', pairs: [], ask: '', back: '', summary: '', keyPoints: '',
};
const row = (letter: string, from: string, to: string, label = '', unit = ''): NumberRow => ({ letter, label, unit, from, to });

/** 新建时先填好一个例子，照着改 */
export const STARTERS: Record<Category, TemplateDraft> = {
  number: {
    ...EMPTY, category: 'number', prompt: '[a] + [b] = ？', answer: '[a+b]', hint: '先凑成十，再算剩下的', numbers: [row('a', '2', '9'), row('b', '2', '9')], rules: 'a+b>10',
  },
  formula: { ...EMPTY, category: 'formula', formula: '路程 = 速度 × 时间', unit: '千米', numbers: [row('a', '40', '90', '速度', '千米/时'), row('b', '2', '6', '时间', '小时')] },
  figure: {
    ...EMPTY, category: 'figure', visual: { type: 'plane-shape', shape: 'rectangle', base: 'a', height: 'b', top: 3, measured: true },
    prompt: '这个长方形的面积是多少平方厘米？', answer: '[a*b]', wrong: ['[(a+b)*2]', '', ''], hint: '长方形的面积 = 长 × 宽', numbers: [row('a', '5', '12'), row('b', '2', '9')], rules: 'a>b',
  },
  pairs: {
    ...EMPTY, category: 'pairs', ask: '[左]有几条边？',
    pairs: [{ left: '三角形', right: '3 条' }, { left: '正方形', right: '4 条' }, { left: '五边形', right: '5 条' }, { left: '六边形', right: '6 条' }],
  },
};

const places = (text: string) => text.split('.')[1]?.length ?? 0;

export function toDraft({ name, body, card }: TemplateInput): TemplateDraft {
  const shared = { ...EMPTY, category: categoryOf(body), name, summary: plainFractions(card.summary), keyPoints: card.keyPoints.map(plainFractions).join('\n') };
  if (body.kind === 'pairs') {
    return { ...shared, ask: plainFractions(body.ask), back: plainFractions(body.back), pairs: body.pairs.map(({ left, right }) => ({ left: plainFractions(left), right: plainFractions(right) })) };
  }
  const numbers = body.numbers.map((one): NumberRow => ({ letter: one.letter, label: one.label, unit: one.unit, from: one.min.toFixed(one.places), to: one.max.toFixed(one.places) }));
  const { rules, visual } = body;
  if (body.kind === 'formula') return { ...shared, numbers, rules, visual, formula: body.formula, unit: body.unit };
  const wrong = body.wrong.map(plainFractions);
  return {
    ...shared, numbers, rules, visual, prompt: plainFractions(body.prompt), answer: plainFractions(body.answer), hint: plainFractions(body.hint),
    wrong: [wrong[0] ?? '', wrong[1] ?? '', wrong[2] ?? ''],
  };
}

const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];

/** 还没用过的下一个字母 */
export const nextLetter = (draft: TemplateDraft): string => {
  const used = new Set(rowsOf(draft).map((one) => one.letter));
  return LETTERS.find((letter) => !used.has(letter)) ?? 'z';
};

/** 往题目里加一个会变的数用哪个字母：答案里写了、题目和图上还没有的先用上 */
export const promptLetter = (draft: TemplateDraft): string => {
  const shown = new Set(usedLetters({ ...draft, answer: '', wrong: [], hint: '' }));
  return rowsOf(draft).find((one) => !shown.has(one.letter))?.letter ?? nextLetter(draft);
};

/** 要填范围的数：题目或公式里写到几个就有几行，填过的范围留着 */
export function rowsOf(draft: TemplateDraft): NumberRow[] {
  if (draft.category === 'pairs') return [];
  if (draft.category === 'formula') {
    const found = formulaNames(draft.formula);
    if (!found.ok) return [];
    const taken = new Set(draft.numbers.map((one) => one.letter));
    return found.names.map((name) => {
      const old = draft.numbers.find((one) => one.label === name);
      if (old) return old;
      const letter = LETTERS.find((one) => !taken.has(one)) ?? 'z';
      taken.add(letter);
      return row(letter, '1', '10', name);
    });
  }
  return usedLetters(draft).map((letter) => draft.numbers.find((one) => one.letter === letter) ?? row(letter, '1', '10'));
}

/** 改了一行。公式里几个量的字母同时定下来；题目里暂时删掉的数，范围还留着 */
export const withRow = (draft: TemplateDraft, changed: NumberRow): NumberRow[] =>
  draft.category === 'formula'
    ? rowsOf(draft).map((one) => (one.letter === changed.letter ? changed : one))
    : [...draft.numbers.filter((one) => one.letter !== changed.letter), changed];

const filled = ({ pairs }: TemplateDraft) => pairs.filter(({ left, right }) => left.trim() || right.trim());

/** 换成要存的格式；不能出题时说明原因 */
export function readDraft(draft: TemplateDraft): { input: TemplateInput; problem: string | null } {
  const tidy = (text: string) => tidyFractions(text.trim());
  const rows = rowsOf(draft);
  const numbers = rows.map(({ letter, label, unit, from, to }): TemplateNumber => ({
    letter, label, unit: unit.trim(), min: Number(from), max: Number(to), places: Math.max(places(from.trim()), places(to.trim())),
  }));
  const visual = draft.category === 'pairs' ? null : draft.visual;
  const rules = rows.length ? draft.rules.trim() : '';
  const body: TemplateBody =
    draft.category === 'pairs'
      ? { kind: 'pairs', pairs: filled(draft).map(({ left, right }) => ({ left: tidy(left), right: tidy(right) })), ask: tidy(draft.ask), back: tidy(draft.back) }
      : draft.category === 'formula'
        ? { kind: 'formula', formula: draft.formula.trim(), unit: draft.unit.trim(), numbers, rules, visual }
        : { kind: 'number', prompt: tidy(draft.prompt), answer: tidy(draft.answer), wrong: draft.wrong.map(tidy).filter(Boolean), hint: tidy(draft.hint), numbers, rules, visual };
  const input: TemplateInput = {
    name: draft.name.trim(), body, card: { summary: tidy(draft.summary), keyPoints: draft.keyPoints.split('\n').map(tidy).filter(Boolean) },
  };
  const blank = rows.find(({ from, to }) => ![from, to].every((text) => /^\d+(\.\d+)?$/.test(text.trim())));
  const problem = blank
    ? `给${blank.label ? `“${blank.label}”` : ` [${blank.letter}] `}填上从几到几`
    : draft.category === 'figure' && !visual
      ? '先选一种图'
      : templateProblem(input);
  return { input, problem };
}

/** 用模板出几道看看 */
export function sampleQuestions(input: TemplateInput, count: number) {
  const doc: TemplateDoc = { ...input, id: 'preview', order: 0 };
  return generateQuestions({ quizzes: [{ template: 'own:preview', params: {} }], templates: [doc], count, random: Math.random }).questions;
}

/** 能考哪几个量，写在公式下面 */
export function askLabels(input: TemplateInput): string[] {
  const made = compileTemplate({ ...input, id: '', order: 0 });
  const ask = made.ok ? made.template.params.find((spec) => spec.key === 'ask') : undefined;
  return ask?.kind === 'multi' ? ask.options.map((option) => option.label) : [];
}
