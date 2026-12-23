import type { Json, TemplateBody, TemplateDoc, TemplateNumber } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { compileTemplate, findTemplate, formulaNames, generateQuestions, templateProblem, usedLetters } from '../src/index.ts';
import { seeded } from './support.ts';

const n = (letter: string, min: number, max: number, label = '', unit = '', places = 0): TemplateNumber => ({ letter, label, unit, min, max, places });
type Part<K> = Partial<Extract<TemplateBody, { kind: K }>>;
const number = (part: Part<'number'>): TemplateBody => ({ kind: 'number', numbers: [], rules: '', prompt: '', answer: '', wrong: [], hint: '', visual: null, ...part });
const formula = (part: Part<'formula'>): TemplateBody => ({ kind: 'formula', formula: '', unit: '', numbers: [], rules: '', visual: null, ...part });
const doc = (body: TemplateBody): TemplateDoc => ({ id: 't', order: 0, name: '试试', body, card: { summary: '', keyPoints: [] } });

/** 出很多道。params 是知识点自己换的范围 */
function many(body: TemplateBody, params: Record<string, Json> = {}, count = 60) {
  const template = doc(body);
  expect(templateProblem(template)).toBeNull();
  return Array.from({ length: count }, (_, seed) => {
    const { questions, problems } = generateQuestions({ quizzes: [{ template: 'own:t', params }], templates: [template], count: 1, random: seeded(seed) });
    expect(problems).toEqual([]);
    const { prompt, options, visual } = questions[0]!;
    const right = options.filter((option) => option.correct);
    expect(right).toHaveLength(1);
    expect(new Set(options.map((option) => option.value)).size).toBe(options.length);
    return { prompt, right: right[0]!.value, options, visual, numbers: [...prompt.matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0])) };
  });
}
const problem = (body: TemplateBody) => templateProblem(doc(body));

const distance = formula({ formula: '路程 = 速度 × 时间', unit: '千米', numbers: [n('a', 40, 90, '速度', '千米/时'), n('b', 2, 6, '时间', '小时')] });

describe('数字类模板', () => {
  const body = number({ prompt: '[a] + [b] = ？', answer: '[a+b]', numbers: [n('a', 2, 9), n('b', 2, 9)], rules: 'a+b>10' });

  it('每次换数，条件要符合；知识点可以换自己的范围', () => {
    for (const { right, numbers } of many(body)) {
      expect(numbers[0]! + numbers[1]!).toBe(Number(right));
      expect(Number(right)).toBeGreaterThan(10);
    }
    for (const { numbers } of many(body, { a: [20, 30] })) {
      expect(numbers[0]).toBeGreaterThanOrEqual(20);
      expect(numbers[1]).toBeLessThanOrEqual(9);
    }
  });

  it('小数范围按写的位数出；答案忘了写方括号也认', () => {
    const asked = many(number({ prompt: '[a] × [b] = ？', answer: 'a*b', numbers: [n('a', 0.1, 0.9, '', '', 1), n('b', 2, 9)] }));
    for (const { right, numbers } of asked) expect(Number(right)).toBeCloseTo(numbers[0]! * numbers[1]!, 6);
    expect(asked.some(({ prompt }) => prompt.startsWith('0.'))).toBe(true);
  });

  it('没有会变的数就是一道固定的题', () => {
    expect(new Set(many(number({ prompt: '1 时等于多少分？', answer: '60 分' }), {}, 5).map(({ prompt }) => prompt)).size).toBe(1);
  });

  it('用到的字母按先后列出来，图上写的也算', () => {
    const { prompt, answer, wrong, hint } = number({ prompt: '[b] 和 [a]', answer: '[a+c]' }) as Extract<TemplateBody, { kind: 'number' }>;
    expect(usedLetters({ prompt, answer, wrong, hint, visual: { type: 'fraction-circle', parts: 'd', shaded: 1 } })).toEqual(['b', 'a', 'c', 'd']);
  });
});

describe('图形类模板', () => {
  it('图上的数和题目里的一起变，画不出来的组合不出', () => {
    const body = number({ prompt: '涂色部分是几分之几？', answer: '{[b]/[a]}', numbers: [n('a', 2, 8), n('b', 1, 8)], visual: { type: 'fraction-circle', parts: 'a', shaded: 'b' } });
    for (const { visual } of many(body)) {
      const { parts, shaded } = visual as unknown as { parts: number; shaded: number };
      expect(shaded).toBeLessThanOrEqual(parts);
    }
  });

  it('图上可以写算式；不变的图也行', () => {
    const body = number({ prompt: '一共几个？', answer: '[a*2]', numbers: [n('a', 2, 9)], visual: { type: 'dots', count: 'a*2' } });
    for (const { visual, right } of many(body, {}, 20)) expect(String(visual!['count'])).toBe(right);
    const [fixed] = many(number({ prompt: '现在几时？', answer: '3 时', visual: { type: 'clock', hour: 3, minute: 0 } }), {}, 1);
    expect(fixed!.visual).toEqual(expect.objectContaining({ type: 'clock', hour: 3 }));
  });

  it('题目和图上都没有会变的数，或者怎么都画不出来时，说明原因', () => {
    expect(problem(number({ prompt: '面积是多少？', answer: '[a*b]', numbers: [n('a', 2, 9), n('b', 2, 9)], visual: { type: 'plane-shape' } }))).toContain('让图上的数每次都变');
    expect(problem(number({ prompt: '几份？', answer: '[a]', numbers: [n('a', 30, 40)], visual: { type: 'fraction-circle', parts: 'a', shaded: 1 } }))).toContain('图画不出来');
  });
});

describe('公式类模板', () => {
  it('每个量都能考，答案代回去是对的', () => {
    const asked = many(distance, {}, 120);
    const kinds = { 路程: 0, 速度: 0, 时间: 0 };
    for (const { prompt, right, numbers } of asked) {
      const wanted = /，(..)是多少/.exec(prompt)![1] as keyof typeof kinds;
      kinds[wanted] += 1;
      if (wanted === '路程') expect(numbers[0]! * numbers[1]!).toBe(Number(right));
      else expect(numbers[1]! * Number(right)).toBe(numbers[0]);
    }
    for (const count of Object.values(kinds)) expect(count).toBeGreaterThan(10);
  });

  it('知识点可以只考其中一种', () => {
    for (const { prompt } of many(distance, { ask: ['b'] }, 20)) expect(prompt).toContain('时间是多少小时？');
  });

  it('条件里可以写量的名字；配的图只在求结果时出现', () => {
    const area = formula({
      formula: '面积 = 底 × 高 ÷ 2', unit: '平方厘米', numbers: [n('a', 3, 12, '底', '厘米'), n('b', 3, 12, '高', '厘米')], rules: '底>高',
      visual: { type: 'plane-shape', shape: 'triangle', base: 'a', height: 'b', measured: true },
    });
    for (const { prompt, numbers, options, visual } of many(area, {}, 120)) {
      const forward = prompt.includes('面积是多少');
      expect(visual !== undefined).toBe(forward);
      if (!forward) continue;
      expect(numbers[0]).toBeGreaterThan(numbers[1]!);
      // 忘了除以 2 是常见的错
      expect(options.map((option) => option.value)).toContain(String(numbers[0]! * numbers[1]!));
    }
  });

  it('认得平方、π、括号、反过来写的等号；算得数的字母分大小写', () => {
    expect(formulaNames('S = πr²')).toEqual({ ok: true, result: 'S', names: ['r'] });
    expect(formulaNames('（长＋宽）×2＝周长')).toEqual({ ok: true, result: '周长', names: ['长', '宽'] });
    for (const { prompt, right, numbers } of many(formula({ formula: 'S = πr²', numbers: [n('a', 1, 9, 'r')] }))) {
      if (prompt.includes('S 是多少')) expect(Number(right)).toBeCloseTo(3.14 * numbers[0]! ** 2, 6);
    }
  });

  it.each(['路程', '路程 = ', '路程 = 路程 + 1', '面积 = 3', '甲 + 乙 = 丙 + 丁'])('公式“%s”写得不对时说明原因', (source) => {
    expect(formulaNames(source)).toEqual({ ok: false, message: expect.stringMatching(/.+/) });
    expect(problem(formula({ formula: source }))).not.toBeNull();
  });
});

describe('对照类模板', () => {
  const pairs = [['三角形', '3 条'], ['正方形', '4 条'], ['长方形', '4 条'], ['五边形', '5 条']].map(([left, right]) => ({ left: left!, right: right! }));
  const body: TemplateBody = { kind: 'pairs', pairs, ask: '[左]有几条边？', back: '哪个图形的边是[右]？' };

  it('两个方向都能问；也对的不会当成错误选项', () => {
    const asked = many(body);
    for (const { prompt, right, options } of asked) {
      const forward = pairs.find(({ left }) => prompt.startsWith(left));
      if (forward) expect(right).toBe(forward.right);
      else if (prompt.includes('4 条')) expect(options.filter(({ value }) => value === '正方形' || value === '长方形')).toHaveLength(1);
    }
    expect(asked.some(({ prompt }) => prompt.startsWith('哪个'))).toBe(true);
    for (const { prompt } of many(body, { ask: ['ask'] }, 20)) expect(prompt).toContain('有几条边');
  });

  it.each([
    [{ ...body, pairs: [] }],
    [{ ...body, pairs: pairs.slice(0, 1) }],
    [{ ...body, pairs: [...pairs, { left: '圆', right: '' }] }],
    [{ ...body, ask: '有几条边？' }],
  ])('没填好时说明原因 %#', (bad) => expect(problem(bad)).toMatch(/.+/));
});

describe('找模板', () => {
  it('自带的、自己的都找得到；删掉的说清楚', () => {
    expect(findTemplate('integer-arithmetic', []).ok).toBe(true);
    expect(findTemplate('own:t', [doc(distance)]).ok).toBe(true);
    expect(findTemplate('own:gone', [doc(distance)])).toEqual({ ok: false, message: expect.stringContaining('删掉') });
    const { questions, problems } = generateQuestions({ quizzes: [{ template: 'own:gone', params: {} }], templates: [], count: 3, random: seeded(1) });
    expect([questions.length, problems.length]).toEqual([0, 1]);
  });

  it('同一个模板只准备一次', () => {
    const one = doc(distance);
    expect(compileTemplate(one)).toBe(compileTemplate(one));
  });
});
