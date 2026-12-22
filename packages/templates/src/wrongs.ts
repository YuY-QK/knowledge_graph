// 没写错误答案时自动配：答案里有数字，或者是对错、大小这几种
import type { Random } from '@kg/core';
import { valueKey } from './fraction.ts';
import { shuffle } from './random.ts';

/** 每组里选一个是答案，其余就是错误答案 */
const GROUPS = [['对', '错'], ['√', '×'], ['✓', '✗'], ['正确', '错误'], ['是', '不是'], ['能', '不能'], ['会', '不会'], ['>', '<', '='], ['＞', '＜', '＝'], ['奇数', '偶数'], ['质数', '合数']];

const NUMBER = /\d+(?:\.\d+)?/g;

/** 一个数附近、容易写错的数 */
function near(text: string): string[] {
  const [whole = '', part = ''] = text.split('.');
  const scale = 10 ** part.length;
  const n = Math.round(Number(text) * scale);
  const write = (value: number, places = part.length) => (value / 10 ** places).toFixed(places);
  const close = [n + 1, n - 1, n + 2, n - 2];
  if (n < 3) close.push(n + 3);
  // 进位、退位弄错，十位和个位写反
  if (n >= 10) close.push(n + 10, n - 10);
  if (/^[1-9][1-9]$/.test(text) && text[0] !== text[1]) close.push(Number(text[1]! + text[0]!));
  if (n >= 100) close.push(n + 100, n - 100);
  const found = close.filter((value) => value >= 0 && (value > 0 || n <= 1)).map((value) => write(value));
  // 小数点点错位置
  if (part) found.push(write(n, part.length - 1), write(n, part.length + 1));
  return whole === '' ? [] : found;
}

/**
 * 给答案配 3 个错误的，和答案不相等、互相也不相等。配不出来返回 null。
 * 答案里有几个数时（如 3……2、{3/4}），每次只改其中一个。
 */
export function autoWrongs(answer: string, random: Random): string[] | null {
  const text = answer.trim();
  const group = GROUPS.find((one) => one.includes(text));
  if (group) return shuffle(random, group.filter((one) => one !== text));

  const numbers = [...text.matchAll(NUMBER)];
  if (numbers.length === 0) return null;
  const candidates = numbers.flatMap((match) =>
    near(match[0]).map((value) => text.slice(0, match.index) + value + text.slice(match.index + match[0].length)));
  const swapped = /^\{(\d+)\/(\d+)\}$/.exec(text);
  if (swapped && swapped[1] !== '0') candidates.push(`{${swapped[2]}/${swapped[1]}}`);

  const seen = new Set([valueKey(text)]);
  const result: string[] = [];
  for (const value of shuffle(random, candidates)) {
    const key = valueKey(value);
    if (/\/0\}/.test(value) || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
    if (result.length === 3) break;
  }
  return result.length ? result : null;
}
