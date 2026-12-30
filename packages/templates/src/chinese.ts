// 语文自动出题：会写的字考手写和选字，词语考意思和近反义词，要背的诗文考补上下句、挖空、意思和顺序
import type { Hanzi, Option, Phrase, Question, Random, Recite } from '@kg/core';
import { shuffle } from './random.ts';

/** 看拼音手写；选对的字 */
export type CharAsk = 'write' | 'pick';
/** 选意思；看意思选词；选近义词；选反义词 */
export type PhraseAsk = 'means' | 'word' | 'near' | 'against';
/** 补下一句；补上一句；补挖掉的几个字；选意思；连着的几句排顺序 */
export type LineAsk = 'next' | 'before' | 'gap' | 'means' | 'order';

export interface ChineseSources {
  chars?: readonly Hanzi[];
  phrases?: readonly Phrase[];
  recite?: Recite;
  /** 错过的字、词和句子，先考它们 */
  missed?: readonly string[];
}

/** 字块里最多混进几个用不上的字 */
const EXTRA = 2;
/** 一句超过这么多个字，就不整句盖住 */
const LONG = 9;
/** 一次排几句的顺序 */
const ORDER = 4;
const LETTER = /\p{L}/u;
const blank = (text: string) => [...text].map((char) => (LETTER.test(char) ? '_' : char)).join('');
const bare = (text: string) => text.replace(/[^\p{L}]+$/u, '');
const single = (value: string): Option[] => [{ value, correct: true }];

export const charAsks = ({ near }: Hanzi): CharAsk[] => (near.length > 0 ? ['write', 'pick'] : ['write']);

export function charQuestion(chars: readonly Hanzi[], at: number, ask: CharAsk, random: Random): Question {
  const { char, pinyin, word, near, tip } = chars[at]!;
  const asked = word.replace(char, `（${pinyin}）`);
  const base = { source: { char: at }, ...(tip && { hint: tip }) };
  if (ask === 'write') return { prompt: `看拼音，把缺的字写出来：${asked}`, say: word, write: char, options: single(char), ...base };
  const options = [{ value: char, correct: true }, ...near.slice(0, 3).map((value) => ({ value, correct: false }))];
  return { prompt: `选出正确的字：${asked}`, options: shuffle(random, options), ...base };
}

export const phraseAsks = ({ near, against }: Phrase): PhraseAsk[] => ['means', 'word', ...(near ? (['near'] as const) : []), ...(against ? (['against'] as const) : [])];

export function phraseQuestion(phrases: readonly Phrase[], at: number, ask: PhraseAsk, random: Random): Question {
  const { text, means, near, against } = phrases[at]!;
  const others = shuffle(random, phrases.filter((_, i) => i !== at));
  const make = (prompt: string, right: string, wrong: readonly (string | undefined)[], hint: string): Question => {
    const picked = [...new Set(wrong)].filter((value): value is string => value !== undefined && value !== right && value !== text).slice(0, 3);
    return { prompt, options: shuffle(random, [{ value: right, correct: true }, ...picked.map((value) => ({ value, correct: false }))]), hint, source: { phrase: at } };
  };
  switch (ask) {
    case 'means':
      return make(`“${text}”是什么意思？`, means, others.map((one) => one.means), `“${text}”：${means}`);
    case 'word':
      return make(`哪个词的意思是“${means}”？`, text, others.map((one) => one.text), `“${text}”：${means}`);
    // 最像的错误选项是它的反义词（近义词），放在第一个
    case 'near':
      return make(`“${text}”的近义词是哪个？`, near!, [against, ...others.map((one) => one.near ?? one.text)], `“${text}”：${means}`);
    case 'against':
      return make(`“${text}”的反义词是哪个？`, against!, [near, ...others.map((one) => one.against ?? one.text)], `“${text}”：${means}`);
  }
}

/** 第 at 句所在的那一则：叫什么，从第几句到第几句（不含） */
export function partAt({ title, lines }: Recite, at: number): { name: string; from: number; to: number } {
  let from = at;
  while (from > 0 && !lines[from]!.part) from--;
  const next = lines.findIndex(({ part }, i) => i > at && part);
  return { name: lines[from]!.part ?? `《${title}》`, from, to: next < 0 ? lines.length : next };
}

/** 盖住一句里的几个字，配上可以填的字块。不写 part 就是整句都盖住 */
export function coverLine({ lines }: Recite, at: number, random: Random, part?: string): { cloze: string; tiles: string[] } {
  const { text, near = '' } = lines[at]!;
  const hidden = part ?? text;
  const need = [...hidden].filter((char) => LETTER.test(char));
  // 先混容易写错的，不够再从别的句子里拿
  const others = shuffle(random, lines.flatMap((line, i) => (i === at ? [] : [...line.text].filter((char) => LETTER.test(char)))));
  const extra = [...new Set([...near, ...others])].filter((char) => !text.includes(char)).slice(0, EXTRA);
  return { cloze: text.replace(hidden, blank(hidden)), tiles: shuffle(random, [...need, ...extra]) };
}

/** 第 at 句能怎么考 */
export function lineAsks(recite: Recite, at: number): LineAsk[] {
  const { lines } = recite;
  const { gap, means, text } = lines[at]!;
  const { from, to } = partAt(recite, at);
  const short = [...text].filter((char) => LETTER.test(char)).length <= LONG;
  return [
    ...(at > from && short ? (['next'] as const) : []),
    ...(gap ? (['gap'] as const) : []),
    ...(at < to - 1 && short ? (['before'] as const) : []),
    ...(lines.some((line) => line.means !== means) ? (['means'] as const) : []),
    ...((at - from) % ORDER === 0 && to - at > 2 ? (['order'] as const) : []),
  ];
}

export function lineQuestion(recite: Recite, at: number, ask: LineAsk, random: Random): Question {
  const { lines } = recite;
  const { name, from, to } = partAt(recite, at);
  const { text, means, gap } = lines[at]!;
  const base = { source: { line: at } };
  const covered = (prompt: string, part?: string): Question => ({ prompt, ...coverLine(recite, at, random, part), options: single(text), hint: `意思：${means}`, ...base });
  switch (ask) {
    case 'next':
      return covered(`“${bare(lines[at - 1]!.text)}”的下一句是什么？`);
    case 'before':
      return covered(`“${bare(lines[at + 1]!.text)}”的上一句是什么？`);
    case 'gap':
      return covered(`把${name}的这一句补完整。`, gap);
    case 'means': {
      const wrong = shuffle(random, [...new Set(lines.map((line) => line.means))].filter((other) => other !== means)).slice(0, 3);
      return { prompt: `“${bare(text)}”是什么意思？`, options: shuffle(random, [{ value: means, correct: true }, ...wrong.map((value) => ({ value, correct: false }))]), ...base };
    }
    case 'order': {
      const right = lines.slice(at, Math.min(at + ORDER, to)).map((line) => line.text);
      const whole = at === from && at + right.length === to;
      let tiles = shuffle(random, right);
      if (tiles.join('') === right.join('')) tiles = [...tiles.slice(1), tiles[0]!];
      return { prompt: `把${name}${whole ? '的' : '里这几个'}句子排好顺序。`, cloze: right.map(() => '_').join('\n'), tiles, options: single(right.join('')), ...base };
    }
  }
}

/** 错过的在前，最多占一半 */
const queueOf = (random: Random, count: number, all: readonly number[], missed: (at: number) => boolean): number[] => {
  const mixed = shuffle(random, all);
  const again = mixed.filter(missed).slice(0, Math.ceil(count / 2));
  return [...again, ...mixed.filter((at) => !again.includes(at))];
};

/** 一个字接一个字地出，大多要自己写，每三个里有一个是选 */
export function charSource({ chars = [], missed = [] }: ChineseSources, count: number, random: Random): (() => Question) | null {
  if (chars.length === 0) return null;
  const wrong = (at: number) => missed.includes(chars[at]!.char);
  const queue = queueOf(random, count, chars.map((_, at) => at), wrong);
  let turn = 0;
  return () => {
    const at = queue[turn % queue.length]!;
    const pick = turn++ % 3 === 2 && charAsks(chars[at]!).includes('pick') && !wrong(at);
    return charQuestion(chars, at, pick ? 'pick' : 'write', random);
  };
}

/** 四种问法轮着来；错过的先考 */
export function phraseSource({ phrases = [], missed = [] }: ChineseSources, count: number, random: Random): (() => Question) | null {
  if (phrases.length < 2) return null;
  const queue = queueOf(random, count, phrases.map((_, at) => at), (at) => missed.includes(phrases[at]!.text));
  const start = Math.floor(random() * 4);
  let turn = 0;
  return () => {
    const at = queue[turn % queue.length]!;
    const asks = phraseAsks(phrases[at]!);
    return phraseQuestion(phrases, at, asks[(start + turn++) % asks.length]!, random);
  };
}

export function lineSource({ recite, missed = [] }: ChineseSources, count: number, random: Random): (() => Question) | null {
  if (!recite) return null;
  const { lines } = recite;
  const queue = queueOf(random, count, lines.map((_, at) => at), (at) => missed.includes(lines[at]!.text));
  const start = Math.floor(random() * 5);
  let turn = 0;
  return () => {
    const at = queue[turn % queue.length]!;
    const asks = lineAsks(recite, at);
    return lineQuestion(recite, at, asks[(start + turn++) % asks.length]!, random);
  };
}

/** 做错以后：字再写一遍，词和句子换一种问法 */
export function askChineseAgain({ chars = [], phrases = [], recite }: ChineseSources, wrong: Question, random: Random): Question | undefined {
  const { source } = wrong;
  if (source && 'char' in source && chars[source.char]) return charQuestion(chars, source.char, 'write', random);
  const other = (all: readonly Question[]) => shuffle(random, all.filter(({ prompt }) => prompt !== wrong.prompt))[0] ?? all[0];
  if (source && 'phrase' in source && phrases[source.phrase]) return other(phraseAsks(phrases[source.phrase]!).map((ask) => phraseQuestion(phrases, source.phrase, ask, random)));
  if (!recite || !source || !('line' in source) || !recite.lines[source.line]) return undefined;
  return other(lineAsks(recite, source.line).map((ask) => lineQuestion(recite, source.line, ask, random)));
}

/** 把放好的字块填进空里 */
export function fillCloze(cloze: string, placed: readonly string[]): string {
  let at = 0;
  return cloze.replace(/_/g, () => placed[at++] ?? '').replace(/\n/g, '');
}

export function judgeCloze(question: Question, placed: readonly string[]): Option {
  const right = question.options.find((option) => option.correct)!;
  const value = fillCloze(question.cloze!, placed);
  return value === right.value ? right : { value, correct: false };
}

/** 手写的结果。记进错题的是哪里没写对，不是写成了什么 */
export function judgeWritten(question: Question, result: 'right' | 'helped' | 'forgot'): Option {
  if (result === 'right') return question.options.find((option) => option.correct)!;
  return { value: result === 'helped' ? '有笔画没写对' : '没想起来怎么写', correct: false };
}
