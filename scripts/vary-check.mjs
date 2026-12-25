// 检查变数题：代回原来的数要和原题一字不差（生成时查）；随机出很多道，解析里的每个等式另外算一遍都要对。
import { prepareVaried, readText } from '../packages/templates/src/varied.ts';
import { parseFormula, readNumber } from '../packages/templates/src/formula.ts';
import { ownProblem } from '../packages/templates/src/own.ts';
import { seeded } from './seeded.mjs';

const TOKEN = /\{\d+\/\d+\}|\d+(?:\.\d+)?/g;

/**
 * 照顺序写明每个数怎么算：题目 | 答案 | 解析，空格隔开。
 * “.” 表示这个数不变；分数写成 a:b 时上下两格分开写，写成一个算式时整个换成得数。
 */
export function applyMarks(question, marks) {
  const parts = marks.split('|').map((part) => part.trim().split(/\s+/).filter(Boolean));
  const result = {};
  for (const [i, key] of ['prompt', 'answer', 'hint'].entries()) {
    if (i >= parts.length) break;
    const list = parts[i] ?? [];
    const text = question[key] ?? '';
    const count = [...text.matchAll(TOKEN)].length;
    if (count !== list.length) return { problem: `规则写了 ${list.length} 个数，${key} 里有 ${count} 个：${text}` };
    let at = 0;
    result[key] = text.replace(TOKEN, (token) => {
      const mark = list[at++];
      if (mark === '.') return token;
      const pair = token[0] === '{' && /^(.+):(.+)$/.exec(mark);
      return pair ? `{${pair.slice(1).map((one) => (/^\d+$/.test(one) ? one : `[${one}]`)).join('/')}}` : `[${mark}]`;
    });
  }
  return result;
}

/** 一段文字里的算式，两边都算一遍；不对就返回那一段 */
export function wrongEquation(text) {
  const value = (side) => {
    const plain = side.replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/（/g, '(').replace(/）/g, ')');
    // 只有数、运算符和括号，可以放心算
    if (!/^[\d.+\-*/()\s]+$/.test(plain) || !/\d/.test(plain)) return null;
    try {
      return Function(`return (${plain})`)();
    } catch {
      return null;
    }
  };
  const clean = text.replace(/（(?:[^\d（）]*|平方厘米|平方米)）/g, '');
  for (const { 0: whole, index } of clean.matchAll(/[\d（({][\d.\s+−×÷()（）{}/%]*(?:=\s*[\d（({][\d.\s+−×÷()（）{}/%]*)+/g)) {
    // “□ + 8 = 13”不是完整的算式
    if (/[+−×÷]\s*$/.test(clean.slice(0, index))) continue;
    // “25 ÷ 7 = 3 余 4”另外看
    const next = clean.slice(index + whole.length);
    const rest = /^(?:（[^（）]*）|[一-龥])?\s*余 ?(\d+)/.exec(next);
    const sides = whole.split('=').map((side) => side.trim()).filter(Boolean);
    if (rest) {
      const [a, b] = sides[0].split('÷').map(Number);
      if (Math.floor(a / b) !== Number(sides[1]) || a % b !== Number(rest[1])) return whole + rest[0];
      continue;
    }
    // “2 米 = 200 厘米”两边单位不同，不会连在一起，这里碰不到
    const all = sides.map(value).filter((one) => one !== null);
    if (all.some((one) => Math.abs(one - all[0]) > 1e-9 * Math.max(1, Math.abs(all[0])))) return whole;
  }
  return null;
}

/** 代进哪些数，题目正好是 prompt：一组组给出来 */
function* fitting(made, prompt) {
  const write = readText(made.prompt, new Set(), { signed: true, fraction: made.lowest ? 'needed' : undefined });
  const ranges = [...made.vars.matchAll(/([a-z])=(-?\d+(?:\.\d+)?)~(-?\d+(?:\.\d+)?)/g)].map(([, name, low, high]) => {
    const places = Math.max(low.split('.')[1]?.length ?? 0, high.split('.')[1]?.length ?? 0);
    return { name, low: Math.round(low * 10 ** places), high: Math.round(high * 10 ** places), places };
  });
  // 题目里单独写的字母，直接从题目里读出来，不用一个个试
  const unit = new Map();
  const pattern = made.prompt.split(/(\[[^\]]*\])/).map((part) => {
    const letter = /^\[(?:(\d+)\*)?([a-z])\]$/.exec(part);
    if (letter && !unit.has(letter[2])) {
      unit.set(letter[2], Number(letter[1] ?? 1));
      return `(?<${letter[2]}>\\d+(?:\\.\\d+)?)`;
    }
    return part[0] === '[' ? '.+?' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  const found = new RegExp(`^${pattern}$`).exec(prompt);
  if (!found) return;
  const known = new Map(Object.entries(found.groups ?? {}).map(([name, text]) => [name, parseFormula(`${text}/${unit.get(name)}`)(new Map())]));
  const inside = ({ name, low, high, places }) => {
    const one = known.get(name);
    const n = one && (one.n / one.d) * 10 ** places;
    return !one || (n > low - 1e-9 && n < high + 1e-9);
  };
  if (!ranges.every(inside)) return;
  const open = ranges.filter(({ name }) => !known.has(name));
  const total = open.reduce((count, { low, high }) => count * (high - low + 1), 1);
  for (let i = 0; i < Math.min(total, 200000); i++) {
    let rest = i;
    const values = new Map(known);
    for (const { name, low, high, places } of open) {
      values.set(name, readNumber(((low + (rest % (high - low + 1))) / 10 ** places).toFixed(places)));
      rest = Math.floor(rest / (high - low + 1));
    }
    if (write(values) === prompt) yield values;
  }
}
const writeAnswer = (made) => readText(made.answer, new Set(), { signed: true, fraction: made.lowest ? 'always' : undefined });

/** 有没有一组范围里的数，代进去正好是原题 */
export function fitsOriginal(question, made) {
  const answer = writeAnswer(made);
  for (const values of fitting(made, question.prompt)) if (made.cases || answer(values) === question.answer) return true;
  return false;
}

/** 屏幕上这道题是由 made 出的话，正确答案是什么；不是它出的返回 undefined */
export function answerFor(made, prompt) {
  for (const values of fitting(made, prompt)) return writeAnswer(made)(values);
  return undefined;
}

/** 变数题有没有问题；没有返回 null。answered：原题的解析里写了答案的，新的解析里也要有新的答案 */
export function variedProblem(question, made, answered = false) {
  const problem = ownProblem(made);
  if (problem) return problem;
  const { make } = prepareVaried(made);
  const random = seeded(3);
  const seen = new Set();
  // 原题故意写错的算式（“小华说 42 ÷ 6 = 8”）、带单位换算的（“1000（毫升）= 1 升”）不查
  const checked = ['hint', 'prompt'].filter((key) => !wrongEquation(question[key] ?? ''));
  for (let i = 0; i < 300; i++) {
    const one = make(random);
    const answer = one.options.find((option) => option.correct).value;
    seen.add(one.prompt);
    if (/undefined|NaN|\[|\]/.test(one.prompt + answer + (one.hint ?? ''))) return `写出来不对：${one.prompt}`;
    const bad = checked.map((key) => wrongEquation(one[key] ?? '')).find(Boolean);
    if (bad) return `解析里的算式不对：${bad}（${one.prompt}）`;
    if (question.hint && !one.hint) return `解析写不出来：${one.prompt}`;
    if (answered && question.hint?.includes(question.answer) && !one.hint.includes(answer)) return `解析里没有答案 ${answer}：${one.prompt}`;
    if (one.options.length < 2) return '配不出错误答案';
  }
  return seen.size < 4 ? `只变得出 ${seen.size} 道` : null;
}
