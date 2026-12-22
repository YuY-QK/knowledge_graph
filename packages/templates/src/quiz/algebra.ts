import type { Question, Random } from '@kg/core';
import { choices, near, wrong, type Wrong } from '../options.ts';
import { list, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

/** 用含有字母的式子表示数量 */
const EXPRESSIONS: ((n: number) => { prompt: string; answer: string; wrongs: string[]; hint: string })[] = [
  (n) => ({ prompt: `一支铅笔 ${n} 元，买 a 支要付（ ）元`, answer: `${n}a`, wrongs: [`a + ${n}`, `a − ${n}`, `a ÷ ${n}`], hint: `a 个 ${n} 元用乘法，${n} × a 写成 ${n}a` }),
  (n) => ({ prompt: `小明今年 a 岁，姐姐比他大 ${n} 岁，姐姐今年（ ）岁`, answer: `a + ${n}`, wrongs: [`${n}a`, `a − ${n}`, `a ÷ ${n}`], hint: `大 ${n} 岁，就是在 a 上加 ${n}` }),
  (n) => ({ prompt: `一根绳子长 a 米，用去 ${n} 米，还剩（ ）米`, answer: `a − ${n}`, wrongs: [`a + ${n}`, `${n} − a`, `${n}a`], hint: '还剩的 = 原来的 − 用去的' }),
  (n) => ({ prompt: `a 块糖平均分给 ${n} 个小朋友，每人分（ ）块`, answer: `a ÷ ${n}`, wrongs: [`${n}a`, `${n} ÷ a`, `a − ${n}`], hint: '平均分用除法，总数写在前面' }),
];

interface Equation {
  text: string;
  x: number;
  wrongs: (Wrong | false)[];
}
type Solve = (x: number, k: number, m: number) => Equation;

/** 解一道方程，x 是答案，k 是倍数，m 是加减的数 */
const equation = (label: string, solve: Solve) => ({
  label,
  make(params: Params, random: Random): Question {
    const value = (key: string) => int(random, ...range(params, key));
    const { text, x, wrongs } = solve(value('x'), value('k'), value('m'));
    return choices(random, { prompt: `${text}，x = （ ）`, answer: x, wrongs, ...near(random, x) });
  },
});

/** “比几倍多（少）几”的应用题：公鸡 x 只，母鸡 total 只 */
function chickens(params: Params, random: Random) {
  const [x, k, m] = ['x', 'k', 'm'].map((key) => int(random, ...range(params, key))) as [number, number, number];
  // 少几只时，结果至少还剩 1 只
  const more = k * x <= m || random() < 0.5;
  return { x, k, m, more, total: more ? k * x + m : k * x - m, word: more ? '多' : '少', sign: more ? '+' : '−', opposite: more ? '−' : '+' };
}

// 加一种问法在这里加一项
const ASKS: Record<string, { label: string; make(params: Params, random: Random): Question }> = {
  expression: {
    label: '用含有字母的式子表示',
    make(params, random) {
      const { prompt, answer, wrongs, hint } = pick(random, EXPRESSIONS)(int(random, ...range(params, 'k')));
      return choices(random, { prompt, answer, wrongs: wrongs.map((w) => wrong(w, 'wrong-relation', hint)), fill: () => answer, spare: (i) => `a + ${100 + i}` });
    },
  },
  value: {
    label: '求式子的值',
    make(params, random) {
      const [a, k, m] = ['x', 'k', 'm'].map((key) => int(random, ...range(params, key))) as [number, number, number];
      const minus = k * a > m && random() < 0.5;
      const rest = minus ? -m : m;
      return choices(random, {
        prompt: `当 a = ${a} 时，${k}a ${minus ? '−' : '+'} ${m} = （ ）`,
        answer: k * a + rest,
        wrongs: [
          wrong(Number(`${k}${a}`) + rest, 'joined-digits', `${k}a 表示 ${k} × a，不是把两个数字连在一起`),
          wrong(k + a + rest, 'added-instead', `${k}a 表示 ${k} × a，不是 ${k} + a`),
        ],
        ...near(random, k * a + rest),
      });
    },
  },
  add: equation('x + 5 = 12', (x, _, m) => ({
    text: `x + ${m} = ${x + m}`,
    x,
    wrongs: [wrong(x + 2 * m, 'wrong-inverse', `方程两边要同时减去 ${m}`)],
  })),
  subtract: equation('x − 5 = 12', (s, _, m) => ({
    text: `x − ${m} = ${s}`,
    x: s + m,
    wrongs: [s >= m && wrong(s - m, 'wrong-inverse', `方程两边要同时加上 ${m}`)],
  })),
  times: equation('3x = 12', (x, k) => ({
    text: `${k}x = ${k * x}`,
    x,
    wrongs: [wrong(k * x - k, 'wrong-inverse', `${k}x 表示 ${k} × x，方程两边要同时除以 ${k}`), wrong(k * x, 'stopped-early', `还要除以 ${k}`)],
  })),
  divide: equation('x ÷ 3 = 4', (q, k) => ({
    text: `x ÷ ${k} = ${q}`,
    x: q * k,
    wrongs: [wrong(q + k, 'wrong-inverse', `方程两边要同时乘 ${k}`), wrong(q, 'stopped-early', `还要乘 ${k}`)],
  })),
  'times-add': equation('3x + 5 = 20', (x, k, m) => ({
    text: `${k}x + ${m} = ${k * x + m}`,
    x,
    wrongs: [wrong(k * x, 'stopped-early', `这是 ${k}x，还要除以 ${k}`), wrong(k * x + m - k, 'wrong-inverse', `先把 ${k}x 看成一个整体，两边同时减去 ${m}`)],
  })),
  'times-subtract': equation('3x − 5 = 10', (x, k, m) => {
    const total = Math.max(1, k * x - m);
    const taken = k * x - total;
    // x 太小、不够减时少减一些，保证方程右边至少是 1
    return {
      text: `${k}x − ${taken} = ${total}`,
      x,
      wrongs: [wrong(k * x, 'stopped-early', `这是 ${k}x，还要除以 ${k}`), total > taken && wrong(total - taken, 'wrong-inverse', `先把 ${k}x 看成一个整体，两边同时加上 ${taken}`)],
    };
  }),
  bracket: equation('3(x + 2) = 24', (x, k, m) => ({
    text: `${k}(x + ${m}) = ${k * (x + m)}`,
    x,
    wrongs: [wrong(x + m, 'stopped-early', `这是 x + ${m}，还要减去 ${m}`), wrong(k * (x + m) - m, 'wrong-inverse', `先把 x + ${m} 看成一个整体，两边同时除以 ${k}`)],
  })),
  'pick-equation': {
    label: '应用题：选出正确的方程',
    make(params, random) {
      const { x, k, m, total, word, sign, opposite } = chickens(params, random);
      const hint = `公鸡的 ${k} 倍是 ${k}x，${word} ${m} 只就是 ${k}x ${sign} ${m}`;
      return choices(random, {
        prompt: `公鸡有 x 只，母鸡有 ${total} 只，母鸡比公鸡的 ${k} 倍${word} ${m} 只。下面哪个方程是对的？`,
        answer: `${k}x ${sign} ${m} = ${total}`,
        wrongs: [
          wrong(`${k}x ${opposite} ${m} = ${total}`, 'wrong-relation', hint),
          wrong(`${k}(x ${sign} ${m}) = ${total}`, 'wrong-relation', hint),
          // 2 × 2 = 2 + 2，这时两种写法一样大
          k * x !== k + x && wrong(`x + ${k} ${sign} ${m} = ${total}`, 'wrong-relation', `${k} 倍用乘法，不是加 ${k}`),
        ],
        fill: () => `${k}x ${sign} ${m + int(random, 1, 5)} = ${total}`,
        spare: (i) => `${k}x + ${m + total + i} = ${total}`,
      });
    },
  },
  'solve-problem': {
    label: '应用题：算出答案',
    make(params, random) {
      const { x, k, m, more, total, word, sign } = chickens(params, random);
      return choices(random, {
        prompt: `母鸡有 ${total} 只，比公鸡的 ${k} 倍${word} ${m} 只，公鸡有几只？`,
        answer: x,
        wrongs: [
          wrong(k * x, 'stopped-early', `这是公鸡的 ${k} 倍，还要除以 ${k}`),
          wrong(k * total + (more ? m : -m), 'wrong-relation', `设公鸡有 x 只，方程是 ${k}x ${sign} ${m} = ${total}`),
        ],
        ...near(random, x),
      });
    },
  },
};

export const algebra: QuizTemplate = {
  id: 'algebra',
  name: '用字母表示和解方程',
  description: '用字母表示数量、求式子的值、解方程、列方程',
  params: [
    { key: 'ask', label: '问什么', kind: 'multi', options: Object.entries(ASKS).map(([value, a]) => ({ value, label: a.label })), default: ['add', 'times'] },
    { key: 'x', label: '未知数的范围', kind: 'range', min: 2, max: 50, default: [2, 15] },
    { key: 'k', label: '倍数的范围', kind: 'range', min: 2, max: 20, default: [2, 9] },
    { key: 'm', label: '加上或减去的数', kind: 'range', min: 1, max: 50, default: [2, 20] },
  ],
  mistakes: [
    { id: 'wrong-relation', label: '数量关系弄错' },
    { id: 'joined-digits', label: '把 3a 看成几十几' },
    { id: 'added-instead', label: '把 3a 看成 3 + a' },
    { id: 'wrong-inverse', label: '方程两边做错了运算' },
    { id: 'stopped-early', label: '少算了最后一步' },
  ],
  generate: (params, random) => ASKS[pick(random, list(params, 'ask'))]!.make(params, random),
};
