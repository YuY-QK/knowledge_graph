// 把答案拆成文字和数：孩子自己填时，数的地方变成空格
export type Piece = { text: string } | { value: string; fraction: boolean };

const NUMBER = /([−-]?)(\{\d+\/\d+\}|\d+(?:\.\d+)?)/g;

/** 如 3……2 拆成 3、……、2；−{1/2} 算一个数 */
export function splitAnswer(answer: string): Piece[] {
  const pieces: Piece[] = [];
  let from = 0;
  for (const match of answer.matchAll(NUMBER)) {
    // 单位里的数，如 m2，不用填
    if (match[1] === '' && /[a-z]$/i.test(answer.slice(0, match.index))) continue;
    // 前面还有数、字母或右括号的，是减号，不是负号
    const minus = match[1] !== '' && /[\da-z)）}]\s*$/i.test(answer.slice(0, match.index));
    const start = match.index + (minus ? 1 : 0);
    if (start > from) pieces.push({ text: answer.slice(from, start) });
    pieces.push({ value: minus ? match[2]! : match[0], fraction: match[2]!.startsWith('{') });
    from = match.index + match[0].length;
  }
  if (from < answer.length) pieces.push({ text: answer.slice(from) });
  return pieces;
}
