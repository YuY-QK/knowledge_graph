// 给变数题定数字范围：和原来的数差不多大，每一步的得数也差不多大（整除、不出负数、位数和进退位一样）。
import { parseFormula } from '../packages/templates/src/formula.ts';
import { seeded } from './seeded.mjs';

const placesOf = (text) => String(text).split('.')[1]?.length ?? 0;
const digits = (n) => String(n).length;

/** 整数得数的上下限：20 以内分成一位数、10、十几，再大的位数不变 */
function classOf(n) {
  if (n < 10) return [1, 9];
  if (n === 10) return [5, 19];
  if (n < 20) return [11, 19];
  return [Math.max(20, 10 ** (digits(n) - 1)), 10 ** digits(n) - 1];
}

/** 一个数的范围。整十整百的记成几个十、几个百，unit 是 10、100 */
function rangeOf(text) {
  const places = placesOf(text);
  if (places) {
    const n = Math.round(Number(text) * 10 ** places);
    const [low, high] = [Math.max(2, Math.round(n * 0.4)), Math.round(n * 1.9)].map((value) => (value / 10 ** places).toFixed(places));
    return { unit: 1, low, high };
  }
  let n = Number(text);
  let unit = 1;
  while (n >= 10 && n % 10 === 0) [n, unit] = [n / 10, unit * 10];
  if (n < 10) return { unit, low: unit > 1 ? 1 : 2, high: 9 };
  if (n < 20 && unit === 1) return { unit, low: 11, high: 19 };
  return { unit, low: Math.max(10 ** (digits(n) - 1), Math.round(n * 0.4)), high: Math.min(10 ** digits(n) - 1, Math.round(n * 1.9)) };
}

/** sample 是每个字母原来的数，steps 是每一步的得数。返回 { vars, scale }，scale 是整十整百的字母要乘多少 */
export function autoVars({ prompt, sample, steps }) {
  const letters = Object.keys(sample);
  const ranges = Object.fromEntries(letters.map((letter) => [letter, rangeOf(sample[letter])]));
  const scale = Object.fromEntries(letters.filter((letter) => ranges[letter].unit > 1).map((letter) => [letter, ranges[letter].unit]));
  const scaled = (formula) => scaleFormula(formula, scale);
  const random = seeded(1);
  const draws = Array.from({ length: 2000 }, () => new Map(letters.map((letter) => {
    const { low, high } = ranges[letter];
    const size = 10 ** placesOf(low);
    const n = Math.round(low * size) + Math.floor(random() * (Math.round((high - low) * size) + 1));
    return [letter, { n, d: size }];
  })));
  const conditions = [];
  const need = (text, test) => {
    if (!conditions.includes(text) && draws.some((values) => !test(values))) conditions.push(text);
  };
  const decimal = prompt.includes('用小数作答');
  steps.forEach(({ value, formula, rest }, i) => {
    const f = scaled(formula);
    const read = parseFormula(f);
    const at = (values) => {
      const found = read(values);
      return found ? found.n / found.d : NaN;
    };
    const places = placesOf(value);
    const last = i === steps.length - 1;
    if (rest) return need(`${f}>0`, (values) => at(values) > 0);
    const [low, high] = places ? [0, 0] : classOf(value);
    if (places) need(`${f}>0`, (values) => at(values) > 0);
    else {
      need(`${f}>=${low}`, (values) => at(values) >= low);
      need(`${f}<=${high}`, (values) => at(values) <= high);
    }
    const size = 10 ** places;
    const whole = (values) => Math.abs(at(values) * size - Math.round(at(values) * size)) < 1e-9;
    need(size > 1 ? `${size}*(${f})是1的倍数` : `${f}是1的倍数`, whole);
    if (places && last && decimal) need(`${f}不是1的倍数`, (values) => Math.abs(at(values) - Math.round(at(values))) > 1e-9);
  });
  const vars = [...letters.map((letter) => `${letter}=${ranges[letter].low}~${ranges[letter].high}`), ...conditions].join('；');
  return { vars, scale };
}

/** 公式里的 a 换成 (100*a) */
export function scaleFormula(formula, scale) {
  if (scale[formula]) return `${scale[formula]}*${formula}`;
  return formula.replace(/[a-z]/g, (letter) => (scale[letter] ? `(${scale[letter]}*${letter})` : letter));
}
export const scaleText = (text, scale) => text.replace(/\[([^\]]*)\]/g, (_, formula) => `[${scaleFormula(formula, scale)}]`);
