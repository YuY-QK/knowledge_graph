import type { Json, TemplateBody, TemplateDoc, TemplateNumber } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { compileTemplate, findTemplate, formulaNames, generateQuestions, templateProblem, usedLetters } from '../src/index.ts';
import { seeded } from './support.ts';

const n = (letter: string, min: number, max: number, label = '', unit = '', places = 0): TemplateNumber => ({ letter, label, unit, min, max, places });
type Part<K> = Partial<Extract<TemplateBody, { kind: K }>>;
const plain = { numbers: [], rules: '', visual: null, fill: false, lowest: false, negative: false };
const number = (part: Part<'number'>): TemplateBody => ({ kind: 'number', prompt: '', answer: '', cases: [], wrong: [], hint: '', ...plain, ...part });
const formula = (part: Part<'formula'>): TemplateBody => ({ kind: 'formula', formula: '', unit: '', ...plain, ...part });
const doc = (body: TemplateBody): TemplateDoc => ({ id: 't', order: 0, name: '试试', body, card: { summary: '', keyPoints: [] } });

/** 出很多道。params 是知识点自己换的范围 */
function many(body: TemplateBody, params: Record<string, Json> = {}, count = 60) {
  const template = doc(body);
  expect(templateProblem(template)).toBeNull();
  return Array.from({ length: count }, (_, seed) => {
    const { questions, problems } = generateQuestions({ quizzes: [{ template: 'own:t', params }], templates: [template], count: 1, random: seeded(seed) });
    expect(problems).toEqual([]);
    const { prompt, options, visual, fill } = questions[0]!;
    const right = options.filter((option) => option.correct);
    expect(right).toHaveLength(1);
    expect(new Set(options.map((option) => option.value)).size).toBe(options.length);
    return { prompt, right: right[0]!.value, options, visual, fill, wrong: options.filter((option) => !option.correct).map((option) => option.value), numbers: [...prompt.matchAll(/−?\d+(?:\.\d+)?/g)].map((match) => Number(match[0].replace('−', '-'))) };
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
    const body = number({ prompt: '[b] 和 [a]', answer: '[a+c]', cases: [{ when: 'e>a', answer: '大' }], visual: { type: 'fraction-circle', parts: 'd', shaded: 1 } });
    expect(usedLetters(body as Extract<TemplateBody, { kind: 'number' }>)).toEqual(['b', 'a', 'c', 'd', 'e']);
  });
});

describe('分情况的答案', () => {
  const [a, b] = [n('a', 10, 99), n('b', 10, 99)];
  const compare = number({ prompt: '[a] ○ [b]，○ 里填什么？', cases: [{ when: 'a>b', answer: '>' }, { when: 'a<b', answer: '<' }], answer: '=', numbers: [a, b] });

  it('按条件给答案，每种情况都常考到，别的情况作错误答案', () => {
    const count: Record<string, number> = { '>': 0, '<': 0, '=': 0 };
    for (const { numbers, right, wrong } of many(compare, {}, 150)) {
      const [x = 0, y = 0] = numbers;
      expect(right).toBe(x > y ? '>' : x < y ? '<' : '=');
      expect([...wrong, right].toSorted()).toEqual(['<', '=', '>']);
      count[right]! += 1;
    }
    for (const times of Object.values(count)) expect(times).toBeGreaterThan(25);
  });

  it('其他情况空着就不出；数很多时也一样', () => {
    const { answer: _, ...rest } = compare as Extract<TemplateBody, { kind: 'number' }>;
    const big = number({ ...rest, answer: '', numbers: [n('a', 100, 9999), n('b', 100, 9999)] });
    for (const { numbers, right } of many(big, {}, 80)) expect(right).toBe(numbers[0]! > numbers[1]! ? '>' : '<');
  });

  it('条件可以写倍数、不是倍数和余数；答案可以是算式', () => {
    const odd = number({ prompt: '[a] 是奇数还是偶数？', cases: [{ when: 'a不是2的倍数', answer: '奇数' }], answer: '偶数', numbers: [a] });
    for (const { numbers, right, wrong } of many(odd)) expect([right, ...wrong]).toEqual(numbers[0]! % 2 ? ['奇数', '偶数'] : ['偶数', '奇数']);
    const fare = number({ prompt: '3 千米以内 10 元，超过的每千米 2 元，坐 [a] 千米要几元？', cases: [{ when: 'a<=3', answer: '10' }], answer: '[10+(a-3)*2]', numbers: [n('a', 1, 9)] });
    for (const { prompt, right } of many(fare)) {
      const far = Number(/坐 (\d+)/.exec(prompt)![1]);
      expect(Number(right)).toBe(far <= 3 ? 10 : 10 + (far - 3) * 2);
    }
  });

  it.each([
    [{ cases: [{ when: 'a>b', answer: '' }] }, '第 1 种情况还没写完'],
    [{ cases: [{ when: '大一点', answer: '>' }] }, '看不懂“大一点”'],
    [{ cases: [{ when: 'a>b', answer: '多' }], answer: '' }, '再加一种情况'],
    [{ prompt: '' }, '请写题目'],
  ])('没写好时说明原因 %#', (part, message) => expect(problem({ ...compare, ...part } as TemplateBody)).toContain(message));
});

describe('写成最简分数', () => {
  const [a, b, c, d] = [n('a', 1, 9), n('b', 2, 9), n('c', 1, 9), n('d', 2, 9)];
  const read = (text: string) => {
    const [top, bottom] = /^\{(\d+)\/(\d+)\}$/.exec(text)?.slice(1).map(Number) ?? [Number(text), 1];
    return { top: top!, bottom: bottom! };
  };
  const common = (x: number, y: number): number => (y ? common(y, x % y) : x);

  it('直接写 a/b+c/d 就行，得数约好，是整数时写整数', () => {
    const asked = many(number({ prompt: '{[a]/[b]} + {[c]/[d]} = ？', answer: '[a/b+c/d]', numbers: [a, b, c, d], lowest: true }), {}, 200);
    for (const { right, numbers } of asked) {
      const { top, bottom } = read(right);
      const [p = 0, q = 0, r = 0, s = 0] = numbers;
      expect(top * q * s).toBe(bottom * (p * s + r * q));
      expect(common(top, bottom)).toBe(1);
      expect(right).not.toMatch(/\/1\}/);
    }
    expect(asked.some(({ right }) => !right.includes('/'))).toBe(true);
    // 题目里的分数不动，不然就不用约了
    expect(asked.some(({ numbers }) => common(numbers[0]!, numbers[1]!) > 1)).toBe(true);
  });

  it('上下两格分开写的也约；公式里除不尽的也能出', () => {
    for (const { right, numbers } of many(number({ prompt: '把 {[a]/[b]} 约分', answer: '{[a]/[b]}', numbers: [a, b], rules: 'a<b', lowest: true }))) {
      const { top, bottom } = read(right);
      expect([top * numbers[1]!, common(top, bottom)]).toEqual([bottom * numbers[0]!, 1]);
    }
    const speed = formula({ formula: '速度 = 路程 ÷ 时间', numbers: [n('a', 1, 6, '路程'), n('b', 7, 7, '时间')], lowest: true });
    const asked = many(speed);
    expect(asked.some(({ right }) => right.endsWith('/7}'))).toBe(true);
    expect(asked.some(({ prompt }) => /速度是 \{\d\/7\}/.test(prompt))).toBe(true);
    // 题目里除得尽的还写小数，不然小数化分数就不用算了
    for (const { prompt, right } of many(number({ prompt: '把 [a/10] 化成分数', answer: '[a/10]', numbers: [a], lowest: true }))) expect([/把 0\.\d 化/.test(prompt), right.startsWith('{')]).toEqual([true, true]);
    expect(problem({ ...speed, lowest: false } as TemplateBody)).toContain('写成最简分数');
  });

  it('没有会变的数时也约', () => {
    expect(many(number({ prompt: '一半是几分之几？', answer: '{2/4}', lowest: true }), {}, 1)[0]!.right).toBe('{1/2}');
  });
});

describe('负数', () => {
  const [a, b] = [n('a', 1, 9), n('b', 1, 9)];
  const minus = number({ prompt: '[a] − [b] = ？', answer: '[a-b]', numbers: [a, b] });

  it('没勾时不出负数，勾上才出；有一个错误答案是正负号弄反的', () => {
    for (const { right } of many(minus)) expect(Number(right)).toBeGreaterThanOrEqual(0);
    const asked = many({ ...minus, negative: true } as TemplateBody, {}, 120);
    for (const { right, numbers, wrong } of asked) {
      expect(Number(right.replace('−', '-'))).toBe(numbers[0]! - numbers[1]!);
      if (right !== '0') expect(wrong).toContain(right.startsWith('−') ? right.slice(1) : `−${right}`);
      expect(wrong).not.toContain('−0');
    }
    expect(asked.filter(({ right }) => right.startsWith('−')).length).toBeGreaterThan(20);
    expect(problem({ ...minus, rules: 'a<b' } as TemplateBody)).toContain('可以出现负数');
  });

  it('题目里的负数在加减乘除后面加括号，范围能填负数，知识点也能换成负的范围', () => {
    const add = number({ prompt: '[a] + [b] = ？', answer: '[a+b]', numbers: [n('a', -9, 9), n('b', -9, 9)], negative: true });
    const asked = many(add, { b: [-5, -1] }, 80);
    for (const { prompt, right, numbers } of asked) {
      expect(prompt).toMatch(/^−?\d \+ \(−\d\) = ？$/);
      expect(numbers[0]! + numbers[1]!).toBe(Number(right.replace('−', '-')));
    }
    expect(asked.some(({ prompt }) => prompt.startsWith('−'))).toBe(true);
  });

  it('负的分数，负号写在前面；数轴上也能有负数', () => {
    const asked = many(number({ prompt: '[a] ÷ [b] = ？', answer: '[a/b]', numbers: [n('a', -9, -1), n('b', 2, 9)], negative: true, lowest: true }));
    for (const { right } of asked) expect(right).toMatch(/^−(\d|\{\d\/\d\})$/);
    const line = number({ prompt: '箭头指着几？', answer: '[a+b]', numbers: [n('a', -8, -2), n('b', 1, 9)], negative: true, visual: { type: 'number-line', start: 'a', mark: 'b' } });
    for (const { right, visual } of many(line)) expect(Number(right.replace('−', '-'))).toBe(Number(visual!['start']) + Number(visual!['mark']));
  });
});

describe('自己填答案', () => {
  const sum = number({ prompt: '[a] + [b] = ？', answer: '[a+b]个', numbers: [n('a', 2, 9), n('b', 2, 9)] });

  it('模板定好默认怎么答，知识点可以换', () => {
    expect(many(sum, {}, 3).every(({ fill }) => fill)).toBe(false);
    expect(many(sum, { answer: 'fill' }, 3).every(({ fill }) => fill)).toBe(true);
    const filled = { ...sum, fill: true } as TemplateBody;
    expect(many(filled, {}, 3).every(({ fill }) => fill)).toBe(true);
    expect(many(filled, { answer: 'pick' }, 3).some(({ fill }) => fill)).toBe(false);
    expect(many(formula({ ...(distance as object), fill: true }), {}, 3).every(({ fill }) => fill)).toBe(true);
  });

  it.each([
    [{ answer: '对' }, '没有数'],
    [{ prompt: '下面哪个数是 [a] + [b]？' }, '下面哪'],
    [{ answer: '[a]、[b]、[a+b]、[a*b]、[b+1]' }, '最多 4 个'],
  ])('填不了时说明原因，也不给知识点选 %#', (part, message) => {
    expect(problem({ ...sum, ...part, fill: true } as TemplateBody)).toContain(message);
    const made = compileTemplate(doc({ ...sum, ...part } as TemplateBody));
    expect(made.ok && made.template.params.map(({ key }) => key)).toEqual(['a', 'b']);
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
