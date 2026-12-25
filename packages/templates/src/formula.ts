// 变数题里方括号中的算式，如 a+b、(a+b)*2、余(a,b)。用分数精确计算，没有小数误差
import { gcd, lcm } from './fraction.ts';

/** n / d，d 大于 0，已约分 */
export interface Value {
  n: number;
  d: number;
}
export type Values = ReadonlyMap<string, Value>;
/** 算不出来（除以 0 等）时返回 null */
export type Formula = (values: Values) => Value | null;

export class FormulaError extends Error {}

const value = (n: number, d = 1): Value | null => {
  if (!d || !Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return null;
  const g = (gcd(n, d) || 1) * (d < 0 ? -1 : 1);
  return { n: n / g, d: d / g };
};

export function readNumber(text: string): Value {
  const [whole = '', part = ''] = text.split('.');
  return value(Number(whole + part), 10 ** part.length)!;
}

type Apply = (a: Value, b: Value) => Value | null;
const add: Apply = (a, b) => value(a.n * b.d + b.n * a.d, a.d * b.d);
const subtract: Apply = (a, b) => value(a.n * b.d - b.n * a.d, a.d * b.d);
const multiply: Apply = (a, b) => value(a.n * b.n, a.d * b.d);
const divide: Apply = (a, b) => value(a.n * b.d, a.d * b.n);
/** 只对整数有意义的运算 */
const whole = (apply: (a: number, b: number) => number | null): Apply => (a, b) => {
  if (a.d !== 1 || b.d !== 1) return null;
  const result = apply(a.n, b.n);
  return result === null ? null : value(result);
};
const bigger: Apply = (a, b) => (a.n * b.d >= b.n * a.d ? a : b);
const smaller: Apply = (a, b) => (a.n * b.d >= b.n * a.d ? b : a);

/** 能用的函数，都是两个数 */
export const FUNCTIONS: Record<string, Apply> = {
  商: whole((a, b) => (b ? Math.floor(a / b) : null)),
  余: whole((a, b) => (b ? a - b * Math.floor(a / b) : null)),
  最大公因数: whole((a, b) => gcd(a, b)),
  最小公倍数: whole((a, b) => (a && b ? lcm(a, b) : null)),
  较大: bigger,
  较小: smaller,
};

const HALF: Record<string, string> = {
  '＋': '+', '－': '-', '−': '-', '–': '-', '—': '-', '×': '*', '＊': '*', '·': '*', '÷': '/', '／': '/',
  '（': '(', '）': ')', '，': ',', '＝': '=', '＞': '>', '＜': '<', '≥': '>=', '≤': '<=', '≠': '!=', '～': '~', '〜': '~', '；': ';', '：': ':', '。': '.', '．': '.',
};

const clean = (text: string): string =>
  [...text].map((c) => HALF[c] ?? (/[０-９Ａ-Ｚａ-ｚ]/.test(c) ? String.fromCharCode(c.charCodeAt(0) - 0xfee0) : c)).join('').replace(/\s+/g, '');

/** 全角符号换成半角，去掉空格，字母统一小写 */
export const halfWidth = (text: string): string => clean(text).toLowerCase();

/** 解析算式。names 收集用到的字母 */
export function parseFormula(source: string, names: Set<string> = new Set()): Formula {
  const text = halfWidth(source);
  let at = 0;
  const fail = (): never => {
    throw new FormulaError(`看不懂算式“${source.trim()}”`);
  };
  const eat = (token: string) => text.startsWith(token, at) && ((at += token.length), true);
  const both = (left: Formula, right: Formula, apply: Apply): Formula => (values) => {
    const a = left(values);
    const b = a && right(values);
    return a && b ? apply(a, b) : null;
  };

  const sum = (): Formula => {
    let left = product();
    for (;;) {
      if (eat('+')) left = both(left, product(), add);
      else if (eat('-')) left = both(left, product(), subtract);
      else return left;
    }
  };
  const product = (): Formula => {
    let left = factor();
    for (;;) {
      if (eat('*')) left = both(left, factor(), multiply);
      else if (eat('/')) left = both(left, factor(), divide);
      // 2a、3(a+b) 这样省略乘号的
      else if (/[a-zπ(]/.test(text[at] ?? '')) left = both(left, factor(), multiply);
      else return left;
    }
  };
  const factor = (): Formula => {
    const base = single();
    if (eat('²')) return both(base, base, multiply);
    if (eat('³')) return both(both(base, base, multiply), base, multiply);
    return base;
  };
  const single = (): Formula => {
    if (eat('-')) return both(() => ({ n: 0, d: 1 }), factor(), subtract);
    if (eat('(')) {
      const inner = sum();
      return eat(')') ? inner : fail();
    }
    // 小学里圆周率取 3.14
    if (eat('π')) return () => ({ n: 157, d: 50 });
    const number = /^\d+(\.\d+)?/.exec(text.slice(at));
    if (number) {
      at += number[0].length;
      const constant = readNumber(number[0]);
      return () => constant;
    }
    const name = Object.keys(FUNCTIONS).find((one) => text.startsWith(`${one}(`, at));
    if (name) {
      at += name.length + 1;
      const first = sum();
      if (!eat(',')) fail();
      const second = sum();
      return eat(')') ? both(first, second, FUNCTIONS[name]!) : fail();
    }
    const letter = /[a-z]/.exec(text[at] ?? '')?.[0];
    if (!letter) return fail();
    at += 1;
    names.add(letter);
    return (values) => values.get(letter) ?? null;
  };

  const formula = sum();
  return at === text.length ? formula : fail();
}

/** 写成整数或小数；除不尽、超过 4 位小数的写不出来 */
export function writeNumber({ n, d }: Value): string | null {
  for (let places = 0, scale = 1; places <= 4; places++, scale *= 10) {
    if ((n * scale) % d === 0) return ((n * scale) / d / scale).toFixed(places).replace('-', '−');
  }
  return null;
}

/** 写成整数或最简分数 */
export const writeFraction = ({ n, d }: Value): string => `${n < 0 ? '−' : ''}${d === 1 ? Math.abs(n) : `{${Math.abs(n)}/${d}}`}`;

/** 用文字写的公式，如“路程 = 速度 × 时间” */
export interface Equation {
  /** 等号左边的那个量 */
  result: string;
  /** 右边出现的量，按先后，不重复 */
  names: string[];
  /** 右边改写成用字母的算式 */
  write(letterOf: (name: string) => string): string;
}

const NAME = '[\\u4e00-\\u9fff][\\u4e00-\\u9fff\\d]*|[a-zA-Z]';
/** 函数名后面一定有括号；其余连着的汉字或单个字母是一个量 */
const TOKEN = new RegExp(`(?:${Object.keys(FUNCTIONS).join('|')})(?=\\()|${NAME}`, 'g');
const ONE_NAME = new RegExp(`^(?:${NAME})$`);

export function readEquation(source: string): Equation {
  const sides = clean(source).split('=');
  if (sides.length !== 2 || !sides[0] || !sides[1]) throw new FormulaError('公式写成“路程 = 速度 × 时间”这样，中间一个等号');
  // 反过来写成“速度 × 时间 = 路程”也认
  const [result, right] = ONE_NAME.test(sides[0]) ? [sides[0], sides[1]] : [sides[1], sides[0]];
  if (!ONE_NAME.test(result)) throw new FormulaError('等号有一边要只写一个量的名字，如“路程 = 速度 × 时间”');
  const replace = (letterOf: (name: string) => string) => right.replace(TOKEN, (token) => (token in FUNCTIONS && right.includes(`${token}(`) ? token : letterOf(token)));
  const names: string[] = [];
  replace((name) => (names.includes(name) || names.push(name), name));
  if (names.length === 0) throw new FormulaError('公式里要有会变的量，如“速度”“时间”');
  if (names.includes(result)) throw new FormulaError(`“${result}”在等号两边都有，看不出要求什么`);
  return { result, names, write: replace };
}
