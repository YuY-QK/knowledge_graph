// 家长能填的参数里，走到上下限和各种组合，出的题都用独立验算核对
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { quizTemplates, validate, visualTemplates } from '../packages/templates/src/index.ts';
import { checkContent, checkLabs, seeded } from './check-content.mjs';
import { verifyQuestion } from './verify-question.mjs';

const content = (name) => JSON.parse(readFileSync(new URL(`../packages/content/${name}.json`, import.meta.url), 'utf8'));
const [nodes, questions, figures] = ['nodes', 'questions', 'figures'].map(content);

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
  'decimal-arithmetic': [{}, { op: '÷' }, { op: '÷', aPlaces: [0, 0], bPlaces: [1, 2] }],
  'algebra': [{}, { ask: ['divide', 'times-subtract', 'bracket'] }, { ask: ['pick-equation', 'solve-problem'] }],
  'area': [{}, { shapes: ['triangle', 'trapezoid'], ask: ['area', 'height'] }],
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
    const [copy, own, drawn] = structuredClone([nodes, questions, figures]);
    change(copy.find((n) => n.id === id), own, drawn);
    return checkContent(copy, own, drawn).join('\n');
  };

  it('自带的内容没有问题', () => expect(checkContent(nodes, questions, figures)).toEqual([]));

  it('操作台的目录：重名、没填全、少了文件、页面里没有都查得出', () => {
    const lab = (id, title, part = 'lab') => ({ id, title, book: { grade: 1, term: 1 }, parts: [{ id: part, title: `${title}的操作台` }] });
    const page = '<section aria-labelledby="lab-title">';
    expect(checkLabs([lab('a', '甲'), lab('b', '乙')], () => page)).toEqual([]);
    expect(checkLabs([lab('a', '甲'), lab('b', '甲'), { id: 'c', title: '丙' }, lab('d', '丁', 'other')], (id) => (id === 'a' ? undefined : page))).toEqual([
      expect.stringMatching(/a：没有这一页/), expect.stringMatching(/b：编号或名字重复/), expect.stringMatching(/c：没填全/), expect.stringMatching(/d：页面里没有 other/),
    ]);
  });

  it.each([
    ['add9', (n) => (n.quizzes[0].mistakes['forgot-to-split'].root = 'mult'), '不在前置链上'],
    ['add9', (n) => (n.quizzes[0].mistakes.nothing = {}), '没有错误 nothing'],
    ['add9', (n) => (n.quizzes[0].template = 'nothing'), '没有题型'],
    ['add9', (n) => (n.quizzes[0].params.a = [9, 120]), '第一个数的范围'],
    ['add9', (n) => (n.visual = { type: 'nothing' }), '没有插图'],
    ['add9', (n) => (n.lab = 'nothing'), '没有操作台'],
    ['add9', (n) => (n.requires = ['add876']), '绕成了圈'],
    ['add9', (n) => (n.requires = ['lcm']), '比自己学得晚'],
    ['add9', (n) => (n.id = 'add10'), '编号重复'],
    ['add9', (n) => (n.summary = ''), 'summary'],
    ['p014', (n, own) => delete own.p014, '一道题也没有'],
    ['add9', (n, own) => (own.add9[0].answer = ''), 'add9-1'],
    ['add9', (n, own) => (own.add9[1].id = 'add9-1'), '题目编号重复'],
    ['add9', (n, own) => (own.gone = []), '没有这个知识点'],
    ['p014', (n, own) => own.p014[0].figures.pop(), '选项的图和选项对不上'],
    ['add9', (n) => (n.exampleFigure = 'nothing'), '没有图'],
    ['add9', (n, own, drawn) => (drawn.more = '<svg viewBox="0 0 1 1"></svg>'), '没有用到'],
    ['add9', (n, own, drawn) => (drawn[Object.keys(drawn)[0]] = '<svg viewBox="0 0 1 1"><script>1</script></svg>'), '图 '],
    ['lcm', (n) => (n.quizzes[0].mistakes['gave-gcd'].confusedWith = 'nothing'), '不存在或是自己'],
  ])('%s 改坏以后能查出来', (id, change, message) => expect(changed(id, change)).toContain(message));

  const question = (prompt, values, right) => ({ prompt, options: values.map((value) => ({ value, correct: value === right })) });

  it.each([
    ['认不出的题干', question('天上有几颗星？', ['1', '2', '3', '4'], '1')],
    ['答案错了', question('2 + 3 = （ ）', ['4', '5', '6', '7'], '6')],
    ['两个正确答案', question('下面哪个是真分数？', ['{1/2}', '{2/3}', '{4/3}', '{5/3}'], '{1/2}')],
    ['选项相等', question('{1/6} + {2/6} = （ ）', ['{3/6}', '{2/4}', '{5/6}', '{1/6}'], '{3/6}')],
    ['最简分数没约分', question('{1/6} + {2/6} = （ ）\n结果写成最简分数', ['{3/6}', '{1/2}', '{5/6}', '{1/6}'], '{3/6}')],
    ['小数点点错', question('2.4 × 0.8 = （ ）', ['19.2', '1.92', '0.192', '1.91'], '19.2')],
    ['近似数少写了末尾的 0', question('2.96，保留一位小数约是（ ）', ['3', '3.0', '2.9', '2.96'], '3')],
    ['方程解错', question('3x + 5 = 20，x = （ ）', ['15', '5', '4', '6'], '15')],
    ['选了错的方程', question('公鸡有 x 只，母鸡有 20 只，母鸡比公鸡的 3 倍多 5 只。下面哪个方程是对的？', ['3x + 5 = 20', '3x − 5 = 20', '3(x + 5) = 20', 'x + 3 + 5 = 20'], '3x − 5 = 20')],
    ['数对写反', question('第 3 列第 2 行，用数对表示是（ ）', ['(3, 2)', '(2, 3)', '(1, 2)', '(3, 3)'], '(2, 3)')],
    ['两种球一样多', question('盒子里有 3 个红球、3 个蓝球和 1 个白球，任意摸出一个，摸到哪种球的可能性最大？', ['红球', '蓝球', '白球', '绿球'], '红球')],
    ['栽树不能整除', question('在一条长 21 米的小路一边栽树，每隔 5 米栽一棵（两端都栽），一共要栽几棵？', ['4', '5', '6', '7'], '5')],
    ['面积题没有配图', question('三角形的底是 6 厘米，高是 4 厘米，面积是（ ）平方厘米', ['24', '12', '10', '11'], '12')],
    ['只有三个选项', question('2 + 3 = （ ）', ['4', '5', '6'], '5')],
  ])('验算能发现：%s', (_, bad) => expect(verifyQuestion(bad)).toBeTruthy());

  it('要求最简分数时，没约分的写法可以作错误选项', () => {
    expect(verifyQuestion(question('{1/6} + {2/6} = （ ）\n结果写成最简分数', ['{3/6}', '{1/2}', '{5/6}', '{1/6}'], '{1/2}'))).toBeNull();
  });
});
