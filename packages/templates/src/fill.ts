// 孩子自己填答案：哪些题能填、填得对不对
import type { Option, Question } from '@kg/core';
import { splitAnswer, type Piece } from './blanks.ts';
import { gcd, valueKey } from './fraction.ts';
import { options, str } from './params.ts';
import type { ParamSpec, QuizTemplate } from './types.ts';

const MAX_BLANKS = 4;

const blanks = (pieces: readonly Piece[]) => pieces.flatMap((piece) => ('value' in piece ? [piece] : []));

/** 答案不能让孩子自己填时说明原因。答案里的 [算式] 算一个数 */
export function fillProblem(prompt: string, answer: string): string | null {
  const count = blanks(splitAnswer(answer.replace(/[[【][^\]】]*[\]】]/g, '1'))).length;
  if (count === 0) return `“${answer.trim()}”里没有数，孩子没法自己填，要改成从选项里选`;
  if (count > MAX_BLANKS) return `要填的数最多 ${MAX_BLANKS} 个，这个答案要改成从选项里选`;
  return prompt.includes('下面哪') ? '题目问“下面哪”，孩子要看到选项才能答，要改成从选项里选' : null;
}

/** 正确答案拆开后的样子，数的地方给孩子留空 */
export const answerPieces = (question: Question): Piece[] => splitAnswer(question.options.find((option) => option.correct)!.value);

/** 改成孩子自己填。填不了的（答案是文字、要从选项里挑）还是选 */
export function asFill(question: Question): Question {
  const pieces = answerPieces(question);
  if (fillProblem(question.prompt, question.options.find((option) => option.correct)!.value)) return question;
  const signed = question.signed || blanks(pieces).some(({ value }) => /^[−-]/.test(value));
  return { ...question, fill: true, ...(signed && { signed }) };
}

/** 自带的题型里，几个选项的样子不一样（9 个十、7 个一）的，填空会漏掉要考的地方 */
const alike = (question: Question) =>
  new Set(question.options.map(({ value }) => splitAnswer(value).map((piece) => ('text' in piece ? piece.text : '#')).join(''))).size === 1;

const ANSWER: ParamSpec = {
  key: 'answer', label: '孩子怎么答', kind: 'choice', default: 'pick',
  options: options(['pick', '从选项里选'], ['fill', '自己填答案']),
};

/** 给模板加上“孩子怎么答”。own：家长自己做的模板，能不能填已经检查过；start：默认自己填 */
export function answerable(template: QuizTemplate, own?: { start: boolean }): QuizTemplate {
  const without = ({ answer: _, ...rest }: Record<string, unknown>) => rest as Parameters<QuizTemplate['generate']>[0];
  return {
    ...template,
    params: [...template.params, { ...ANSWER, ...(own ? { default: own.start ? 'fill' : 'pick' } : { label: '孩子怎么答（填不了的题还是选）' }) } as ParamSpec],
    ...(template.tidy && {
      tidy: (given) => ({ ...template.tidy!(without(given ?? {})), ...(given?.['answer'] !== undefined && { answer: given['answer'] }) }),
    }),
    ...(template.check && { check: (params) => template.check!(without(params)) }),
    generate(params, random) {
      const question = template.generate(without(params), random);
      return str(params, 'answer') === 'fill' && (own || alike(question)) ? asFill(question) : question;
    },
  };
}

/** 填的一格写整齐：−05 写成 −5，.5 写成 0.5 */
const tidy = (text: string) =>
  text.trim().replace(/-/g, '−').replace(/^(−?)\./, '$10.').replace(/\.$/, '').replace(/^(−?)0+(\d)/, '$1$2').replace(/^−(0(?:\.0+)?)$/, '$1');

/** 每个数一格，分数是上下两格 */
export const boxCount = (pieces: readonly Piece[]): number => blanks(pieces).reduce((count, { fraction }) => count + (fraction ? 2 : 1), 0);

/** 填好的几格放回答案里 */
export function writeFilled(pieces: readonly Piece[], typed: readonly string[]): string {
  let at = 0;
  const next = () => tidy(typed[at++] ?? '');
  return pieces.map((piece) => {
    if ('text' in piece) return piece.text;
    if (!piece.fraction) return next();
    const [top, bottom] = [next(), next()];
    const minus = top.startsWith('−') !== bottom.startsWith('−');
    return `${minus ? '−' : ''}{${top.replace('−', '')}/${bottom.replace('−', '')}}`;
  }).join('');
}

const KEPT = ['一', '两', '三', '四'];

/** 大小对，但没按题目要求的样子写时，说一句怎么改 */
function unfinished(question: Question, values: readonly string[]): string | null {
  const fractions = values.flatMap((value) => {
    const found = /\{(\d+)\/(\d+)\}/.exec(value);
    return found ? [[Number(found[1]), Number(found[2])] as const] : [];
  });
  if ((question.lowest || question.prompt.includes('最简')) && fractions.some(([top, bottom]) => bottom === 1 || gcd(top, bottom) !== 1)) return '大小对了，还要约成最简分数';
  const wanted = /分母是 ?(\d+)/.exec(question.prompt)?.[1];
  if (wanted && fractions.some(([, bottom]) => bottom !== Number(wanted))) return `大小对了，分母要写成 ${wanted}`;
  const kept = /保留([一两三四])位小数/.exec(question.prompt)?.[1];
  if (kept && values.some((value) => (value.split('.')[1]?.length ?? 0) !== KEPT.indexOf(kept) + 1)) return `要写出${kept}位小数，末尾的 0 也要写`;
  return null;
}

/** again：还不算答，说一句让孩子改；否则和点了一个选项一样 */
export type Judged = { again: string } | { option: Option };

/** 填得对不对。相等的写法都算对；和某个常见的错一样时，用那个错的提示 */
export function judgeFill(question: Question, typed: readonly string[]): Judged {
  const value = writeFilled(answerPieces(question), typed);
  if (/\/0*\}/.test(value)) return { again: '分母不能是 0' };
  if (/\{[^}]*\.|\/[^}]*\./.test(value)) return { again: '分子和分母要填整数' };
  const key = (text: string) => splitAnswer(text).map((piece) => ('text' in piece ? piece.text.trim() : valueKey(piece.value))).join('|');
  const same = question.options.filter((option) => key(option.value) === key(value));
  const right = same.find((option) => option.correct);
  const again = right ? unfinished(question, blanks(splitAnswer(value)).map((blank) => blank.value)) : null;
  if (again) return { again };
  return { option: { ...(right ?? same[0] ?? { correct: false }), value } };
}
