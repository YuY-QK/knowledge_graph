import { describe, expect, it } from 'vitest';
import { decimal, fixed, roundDiv } from '../src/decimal.ts';
import { gcd, lcm, raw, reduced, valueKey } from '../src/fraction.ts';
import { choices, wrong } from '../src/options.ts';
import { quizTemplates, resolveParams, validate, type ParamSpec } from '../src/index.ts';
import { int, pick, shuffle } from '../src/random.ts';
import { seeded } from './support.ts';

describe('公共函数', () => {
  it('取整两头都取得到', () => {
    expect([int(() => 0, 3, 5), int(() => 0.999999, 3, 5)]).toEqual([3, 5]);
    expect([pick(() => 0, ['a', 'b']), pick(() => 0.999999, ['a', 'b'])]).toEqual(['a', 'b']);
  });

  it('打乱不丢不重，也不改原数组', () => {
    const list = [1, 2, 3, 4, 5];
    expect([...shuffle(seeded(1), list)].sort()).toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5]);
  });

  it('公因数、公倍数和分数写法', () => {
    expect([gcd(12, 18), gcd(5, 0), lcm(4, 6)]).toEqual([6, 5, 12]);
    expect([raw(2, 4), raw('?', 12), reduced(2, 4), reduced(6, 6), reduced(8, 4)]).toEqual(['{2/4}', '{?/12}', '{1/2}', '1', '2']);
  });

  it('小数的写法和四舍五入', () => {
    expect([fixed(170, 2), fixed(5, 2), fixed(37, 0), decimal(170, 2), decimal(200, 2), decimal(20, 0), decimal(37, -1)]).toEqual(['1.70', '0.05', '37', '1.7', '2', '20', '370']);
    expect([roundDiv(25, 10), roundDiv(24, 10), roundDiv(2, 3), roundDiv(9, 3)]).toEqual([3, 2, 1, 3]);
  });

  it('按大小比较选项', () => {
    expect(valueKey('0.50')).toBe(valueKey('{1/2}'));
    expect(valueKey('1.7')).not.toBe(valueKey('17'));
    expect(valueKey('{2/4}')).toBe(valueKey('{1/2}'));
    expect(valueKey('{6/3}')).toBe(valueKey('2'));
    expect(valueKey('苹果')).toBe('苹果');
    expect(valueKey('{?/4}')).toBe('{?/4}');
  });

  const values = (exactForm: boolean) =>
    choices(seeded(1), {
      prompt: '题',
      answer: '{1/2}',
      wrongs: [wrong('{2/4}', 'a'), wrong('{1/3}'), wrong('{2/6}'), false],
      fill: () => '{3/6}',
      spare: (i) => `{${i}/7}`,
      exactForm,
    }).options.map((o) => o.value);

  it('组装选项：值不重复，随机补不上时按顺序找', () => {
    expect(values(false).sort()).toEqual(['{1/2}', '{1/3}', '{1/7}', '{2/7}']);
  });

  it('规定了写法时，和答案相等的写法最多用一个', () => {
    const { options } = choices(seeded(1), { prompt: '题', answer: '1.70', wrongs: [wrong('1.7'), wrong('1.700'), wrong('2')], fill: () => '1.71', spare: (i) => i, exactForm: true });
    expect(options.map((o) => o.value).sort()).toEqual(['1.7', '1.70', '1.71', '2']);
  });

  it('要求最简分数时，只有常见错误里的未约分写法能当错误选项', () => {
    expect(values(true).sort()).toEqual(['{1/2}', '{1/3}', '{1/7}', '{2/4}']);
  });

  it('凑不出来时报错，不会一直循环', () => {
    expect(() => choices(seeded(1), { prompt: '题', answer: 1, wrongs: [], fill: () => 1, spare: () => 1 })).toThrow('凑不出');
  });
});

describe('参数检查', () => {
  const specs: ParamSpec[] = [
    { key: 'r', label: '范围', kind: 'range', min: 1, max: 9, default: [2, 5] },
    { key: 'n', label: '个数', kind: 'number', min: 0, max: 3, default: 1 },
    { key: 'c', label: '单选', kind: 'choice', options: [{ value: 'x', label: '甲' }], default: 'x' },
    { key: 'm', label: '多选', kind: 'multi', options: [{ value: 'x', label: '甲' }, { value: 'y', label: '乙' }], default: ['x'] },
    { key: 't', label: '开关', kind: 'toggle', default: false },
  ];

  it('补齐默认值，且不共用默认数组', () => {
    const result = resolveParams(specs, { n: 3, m: ['y', 'y'] });
    expect(result).toEqual({ ok: true, params: { r: [2, 5], n: 3, c: 'x', m: ['y'], t: false } });
    if (result.ok) (result.params.r as number[])[0] = 9;
    expect(specs[0]!.default).toEqual([2, 5]);
  });

  it.each([
    [{ r: [5, 2] }, '“范围”应该填两个 1 到 9 之间的整数'],
    [{ r: [0, 2] }, '“范围”'],
    [{ r: [1.5, 2] }, '“范围”'],
    [{ r: [1] }, '“范围”'],
    [{ r: '1-2' }, '“范围”'],
    [{ n: 4 }, '“个数”应该填 0 到 3 之间的整数'],
    [{ n: Number.NaN }, '“个数”'],
    [{ n: '2' }, '“个数”'],
    [{ n: null }, '“个数”'],
    [{ c: 'z' }, '“单选”应该选一个：甲'],
    [{ m: [] }, '“多选”应该至少选一个：甲、乙'],
    [{ m: ['z'] }, '“多选”'],
    [{ t: 1 }, '“开关”应该选开或关'],
    [{ other: 1 }, '没有“other”这一项参数'],
    [{ constructor: 1 }, '没有“constructor”'],
    [null, '名字'],
    [[], '名字'],
  ])('%j 不合理时用中文说明', (params, message) => {
    const result = resolveParams(specs, params);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain(message);
  });

  it.each([
    ['integer-arithmetic', { op: '×', carry: true }, '乘法没有进位'],
    ['integer-arithmetic', { method: 'make-ten' }, '凑十法只用于一位数相加'],
    ['integer-arithmetic', { op: '-', visual: 'dots' }, '配图只支持加法'],
    ['integer-arithmetic', { a: [0, 9], visual: 'dots' }, '圆点图'],
    ['integer-arithmetic', { a: [1, 11], visual: 'ten-frame' }, '十格图'],
    ['integer-arithmetic', { a: [1, 2], b: [1, 2], result: [10, 20] }, '一道题也出不了'],
    ['integer-arithmetic', { op: '-', method: 'break-ten' }, '破十法只用于十几减几'],
    ['integer-arithmetic', { op: '×', method: 'column' }, '不能用在这种运算上'],
    ['integer-arithmetic', { tens: 'both' }, '一道题也出不了'],
    ['compare', { number: [5, 7] }, '至少要有 4 个数'],
    ['place-value', { ask: ['meaning'], tens: [3, 3], ones: [3, 3] }, '十位和个位要能不一样'],
    ['word-problem', { big: [5, 9], small: [5, 9] }, '较小的数'],
    ['decimal-arithmetic', { aPlaces: [0, 1] }, '至少有一个要带小数'],
    ['decimal-arithmetic', { a: [10, 10] }, '末位不是 0'],
    ['area', { shapes: ['composite'], ask: ['height'] }, '组合图形只能求面积'],
    ['classify', { concepts: ['improper'], denominator: [3, 3] }, '分母范围'],
  ])('%s %j 的组合不合理时说明原因', (id, params, message) => {
    const result = validate(quizTemplates.get(id)!, params);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain(message);
  });
});

describe('题型', () => {
  it('编号固定', () => {
    expect([...quizTemplates.keys()]).toEqual([
      'count-objects',
      'compose',
      'integer-arithmetic',
      'equal-sharing',
      'fraction-picture',
      'fraction-arithmetic',
      'factor-multiple',
      'fraction-convert',
      'classify',
      'compare',
      'place-value',
      'money',
      'word-problem',
      'decimal-arithmetic',
      'decimal-laws',
      'rounding',
      'algebra',
      'area',
      'position',
      'tree-planting',
      'sequence',
      'solid',
      'chart',
    ]);
  });

  it.each([...quizTemplates.values()])('$id：默认参数可用，同样的种子结果相同', (template) => {
    const result = validate(template, {});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const run = () => {
      const random = seeded(42);
      return Array.from({ length: 200 }, () => template.generate(result.params, random));
    };
    const questions = run();
    expect(run()).toEqual(questions);
    const known = new Set(template.mistakes.map((m) => m.id));
    for (const option of questions.flatMap((q) => q.options)) {
      if (option.hint) expect(option.mistake).toBeDefined();
      if (option.mistake) expect(known).toContain(option.mistake);
    }
  });
});
