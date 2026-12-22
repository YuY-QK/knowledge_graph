// 家长能填的参数里，走到上下限和各种组合，出的题都用独立验算核对
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { quizTemplates, validate, visualTemplates } from '../packages/templates/src/index.ts';
import { checkContent, seeded } from './check-content.mjs';
import { verifyQuestion } from './verify-question.mjs';

const nodes = JSON.parse(readFileSync(new URL('../packages/content/nodes.json', import.meta.url), 'utf8'));

/** 一项参数的边界值 */
function edges(spec) {
  switch (spec.kind) {
    case 'number':
      return [spec.min, spec.max];
    case 'range':
      return [[spec.min, spec.min], [spec.max, spec.max], [spec.min, spec.max], [spec.min, spec.min + 1], [spec.max - 1, spec.max]];
    case 'toggle':
      return [true, false];
    case 'choice':
      return spec.options.map((o) => o.value);
    case 'multi':
      return [...spec.options.map((o) => [o.value]), spec.options.map((o) => o.value)];
  }
}

/** 随机填一套参数 */
function anything(spec, random) {
  const whole = (min, max) => min + Math.floor(random() * (max - min + 1));
  if (spec.kind === 'number') return whole(spec.min, spec.max);
  if (spec.kind === 'range') {
    // 一半填小范围，更容易碰到凑不满选项的情况
    const a = whole(spec.min, random() < 0.5 ? Math.min(spec.max, spec.min + 12) : spec.max);
    return [a, random() < 0.5 ? Math.min(spec.max, a + whole(0, 2)) : whole(a, spec.max)];
  }
  if (spec.kind === 'multi') {
    const some = spec.options.filter(() => random() < 0.3).map((o) => o.value);
    return some.length ? some : [spec.options[whole(0, spec.options.length - 1)].value];
  }
  const all = edges(spec);
  return all[whole(0, all.length - 1)];
}

function run(template, params, rounds, seed) {
  const result = validate(template, params);
  if (!result.ok) return 0;
  const random = seeded(seed);
  for (let i = 0; i < rounds; i++) {
    const question = template.generate(result.params, random);
    const problem = verifyQuestion(question);
    if (problem) throw new Error(`${template.id} ${JSON.stringify(params)}：${problem}（${question.prompt}）`);
    if (question.visual) {
      const { type, ...visual } = question.visual;
      expect(validate(visualTemplates.get(type), visual)).toMatchObject({ ok: true });
    }
  }
  return 1;
}

/** 让某个参数真正起作用的其他设置 */
const CONTEXTS = {
  'compose': [{}, { ask: ['make-teen', 'ones-of-teen'] }],
  'integer-arithmetic': [{}, { op: '-' }, { op: '×' }],
  'fraction-arithmetic': [
    {},
    { reduce: true },
    { form: 'different' },
    { form: 'different', reduce: true },
    { form: 'mixed' },
    { form: 'mixed', reduce: true },
  ],
  'factor-multiple': [{}, { ask: ['lcm'] }, { ask: ['gcd'] }],
  'fraction-convert': [{}, { ask: ['reduce'] }, { ask: ['lcd', 'convert'] }],
  'classify': [{}, { concepts: ['unit', 'unit-count', 'part-of-whole'] }],
};

describe.each([...quizTemplates.values()])('题型 $id', (template) => {
  it('每项参数取到上下限时各出 200 道，验算通过', () => {
    let used = 0;
    for (const context of CONTEXTS[template.id] ?? [{}]) {
      used += run(template, context, 200, 1);
      for (const spec of template.params) {
        for (const value of edges(spec)) used += run(template, { ...context, [spec.key]: value }, 200, 2);
      }
    }
    expect(used).toBeGreaterThan(0);
  });

  it('参数随便组合：要么说明哪里不对，要么出的题都正确', () => {
    const random = seeded(7);
    for (let i = 0; i < 600; i++) {
      const params = Object.fromEntries(template.params.map((spec) => [spec.key, anything(spec, random)]));
      const result = validate(template, params);
      if (!result.ok) expect(result.message).toMatch(/[一-龥]/);
      else run(template, params, 20, i);
    }
  });
});

it('整数计算里和进位、配图有关的组合', () => {
  const template = quizTemplates.get('integer-arithmetic');
  const cases = [
    { op: '+', a: [0, 0], b: [0, 0] },
    { op: '×', a: [0, 0], b: [0, 99] },
    { op: '×', a: [99, 99], b: [99, 99] },
    { op: '-', a: [0, 99], b: [0, 99], carry: true },
    { op: '+', a: [99, 99], b: [99, 99], carry: true },
    { op: '+', a: [1, 9], b: [1, 9], result: [11, 18], method: 'make-ten', visual: 'ten-frame' },
    { op: '+', a: [1, 9], b: [1, 9], result: [11, 18], method: 'swap' },
    { op: '+', a: [30, 30], b: [30, 30], visual: 'dots' },
    { op: '+', a: [0, 10], b: [0, 10], visual: 'ten-frame' },
  ];
  for (const params of cases) expect(run(template, params, 200, 3), JSON.stringify(params)).toBe(1);
});

describe('内容检查和独立验算', () => {
  const changed = (id, change) => {
    const copy = structuredClone(nodes);
    change(copy.find((n) => n.id === id));
    return checkContent(copy).join('\n');
  };

  it('预置内容没有问题', () => expect(checkContent(nodes)).toEqual([]));

  it.each([
    ['add9', (n) => (n.quizzes[0].mistakes['forgot-to-split'].root = 'mult'), '不在前置链上'],
    ['add9', (n) => (n.quizzes[0].mistakes.nothing = {}), '没有错误 nothing'],
    ['add9', (n) => (n.quizzes[0].template = 'nothing'), '没有题型'],
    ['add9', (n) => (n.quizzes[0].params.a = [9, 120]), '第一个数的范围'],
    ['add9', (n) => (n.visual.type = 'nothing'), '没有插图'],
    ['add9', (n) => (n.requires = ['add876']), '绕成了圈'],
    ['add9', (n) => (n.requires = ['lcm']), '比自己学得晚'],
    ['add9', (n) => (n.id = 'add10'), '编号重复'],
    ['add9', (n) => (n.summary = ''), 'summary'],
    ['lcm', (n) => (n.quizzes[0].mistakes['gave-gcd'].confusedWith = 'nothing'), '不存在或是自己'],
  ])('%s 改坏以后能查出来', (id, change, message) => expect(changed(id, change)).toContain(message));

  const question = (prompt, values, right) => ({ prompt, options: values.map((value) => ({ value, correct: value === right })) });

  it.each([
    ['认不出的题干', question('天上有几颗星？', ['1', '2', '3', '4'], '1')],
    ['答案错了', question('2 + 3 = （ ）', ['4', '5', '6', '7'], '6')],
    ['两个正确答案', question('下面哪个是真分数？', ['{1/2}', '{2/3}', '{4/3}', '{5/3}'], '{1/2}')],
    ['选项相等', question('{1/6} + {2/6} = （ ）', ['{3/6}', '{2/4}', '{5/6}', '{1/6}'], '{3/6}')],
    ['最简分数没约分', question('{1/6} + {2/6} = （ ）\n结果写成最简分数', ['{3/6}', '{1/2}', '{5/6}', '{1/6}'], '{3/6}')],
    ['只有三个选项', question('2 + 3 = （ ）', ['4', '5', '6'], '5')],
  ])('验算能发现：%s', (_, bad) => expect(verifyQuestion(bad)).toBeTruthy());

  it('要求最简分数时，没约分的写法可以作错误选项', () => {
    expect(verifyQuestion(question('{1/6} + {2/6} = （ ）\n结果写成最简分数', ['{3/6}', '{1/2}', '{5/6}', '{1/6}'], '{1/2}'))).toBeNull();
  });
});
