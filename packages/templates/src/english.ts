// 英语自动出题：从单词表和句子出听、认、拼、排四类题，以及拼写和连词成句怎么判
import type { Option, Question, Random, Sentence, Word } from '@kg/core';
import { shuffle } from './random.ts';

/** 听音选词；看英文选中文；看中文选英文；补缺的字母；拼整个词 */
export type WordAsk = 'hear' | 'meaning' | 'english' | 'gap' | 'spell';
/** 听句子选意思；看中文选英文；连词成句 */
export type SentenceAsk = 'hear' | 'english' | 'order';

const LETTER = /[A-Za-z]/;
const letters = (text: string) => [...text].filter((char) => LETTER.test(char)).length;
const loose = (text: string) => text.trim().toLowerCase().replace(/’/g, "'");
/** 孩子自己写答案，不从选项里选 */
export const isTyped = ({ fill, letters: mask, tiles, write }: Question): boolean => fill === true || mask !== undefined || tiles !== undefined || write !== undefined;

const masked = (en: string, from: number, to: number) => [...en].map((char, i) => (i >= from && i < to && LETTER.test(char) ? '_' : char)).join('');

/** 补缺字母时的样子：先用写明的，没写就藏最长的一串元音，再没有就藏中间两个字母 */
export function gapMask({ en, gap }: Pick<Word, 'en' | 'gap'>): string {
  const given = gap ? en.toLowerCase().indexOf(gap.toLowerCase()) : -1;
  if (given >= 0) return masked(en, given, given + gap!.length);
  const vowels = [...en.matchAll(/[aeiou]{2,}/gi)].sort((a, b) => b[0].length - a[0].length)[0];
  if (vowels && vowels[0].length < letters(en)) return masked(en, vowels.index, vowels.index + vowels[0].length);
  const middle = Math.max(1, Math.floor((en.length - 2) / 2));
  return masked(en, middle, middle + 2);
}

/** 和第 at 个不会混的另外几个 */
const others = <T extends Sentence>(all: readonly T[], at: number): T[] => {
  const mine = all[at]!;
  return all.filter((one, i) => i !== at && loose(one.en) !== loose(mine.en) && one.zh !== mine.zh);
};

function choices<T extends Sentence>(all: readonly T[], at: number, side: 'en' | 'zh', random: Random): Option[] {
  const wrong = shuffle(random, [...new Set(others(all, at).map((one) => one[side]))]).slice(0, 3);
  return shuffle(random, [{ value: all[at]![side], correct: true }, ...wrong.map((value) => ({ value, correct: false }))]);
}

/** 第 at 个词能怎么考：先是认，再是写。要会拼的才考写；没有别的词可以混着选时，只能补字母 */
export function wordAsks(words: readonly Word[], at: number, listen: boolean): { read: WordAsk[]; write: WordAsk[] } {
  const read: WordAsk[] = others(words, at).length === 0 ? [] : listen ? ['hear', 'meaning', 'english'] : ['meaning', 'english'];
  return { read, write: words[at]!.spell ? ['gap', 'spell'] : read.length === 0 ? ['gap'] : [] };
}

export function wordQuestion(words: readonly Word[], at: number, ask: WordAsk, random: Random, listen: boolean): Question {
  const word = words[at]!;
  const { en, zh, example } = word;
  const say = listen ? { say: en } : {};
  const hint = example && { hint: `${example.en}\n${example.zh}` };
  const right: Option[] = [{ value: en, correct: true }];
  const base = { source: { word: at }, ...hint };
  switch (ask) {
    case 'hear':
      return { prompt: '听一听，选出听到的单词。', say: en, options: choices(words, at, 'en', random), ...base };
    case 'meaning':
      return { prompt: `“${en}”是什么意思？`, ...say, options: choices(words, at, 'zh', random), ...base };
    case 'english':
      return { prompt: `“${zh}”用英语怎么说？`, options: choices(words, at, 'en', random), ...base };
    case 'gap':
      return { prompt: `把单词补完整：${zh}`, letters: gapMask(word), options: right, ...base };
    case 'spell':
      return { prompt: `拼出这个单词：${zh}`, ...say, letters: masked(en, 0, en.length), options: right, ...base };
  }
}

/** 句末的标点不用孩子排 */
const tilesOf = (en: string) => en.replace(/[.?!]+$/, '').split(/\s+/).filter(Boolean);

export function sentenceAsks(sentences: readonly Sentence[], at: number, listen: boolean): SentenceAsk[] {
  const order: SentenceAsk[] = tilesOf(sentences[at]!.en).length >= 3 ? ['order'] : [];
  if (others(sentences, at).length === 0) return order;
  return [...order, ...(listen ? (['hear'] as const) : []), 'english'];
}

export function sentenceQuestion(sentences: readonly Sentence[], at: number, ask: SentenceAsk, random: Random): Question {
  const { en, zh } = sentences[at]!;
  const source = { sentence: at };
  if (ask === 'hear') return { prompt: '听一听，选出这句话的意思。', say: en, options: choices(sentences, at, 'zh', random), source };
  if (ask === 'english') return { prompt: `“${zh}”用英语怎么说？`, options: choices(sentences, at, 'en', random), source };
  const words = tilesOf(en);
  let tiles = shuffle(random, words);
  // 打乱以后正好是原来的顺序，就转一格
  if (tiles.join(' ') === words.join(' ')) tiles = [...tiles.slice(1), tiles[0]!];
  return { prompt: `连词成句：${zh}`, tiles, options: [{ value: en, correct: true }], source };
}

export interface EnglishSources {
  words?: readonly Word[];
  sentences?: readonly Sentence[];
  /** 错过的单词（英文），先考它们 */
  missed?: readonly string[];
  /** 这台设备读不了英语时是 false，不出听的题；不写就是能读 */
  listen?: boolean;
}

/** 一个词接一个词地出：错过的在前，最多占一半；要会拼的，认和写轮着考。有要会拼的，第一个就考拼，免得一整组都不用写 */
export function wordSource({ words = [], missed = [], listen = true }: EnglishSources, count: number, random: Random): (() => Question) | null {
  if (words.length === 0) return null;
  const all = shuffle(random, words.map((_, at) => at));
  const again = all.filter((at) => missed.includes(words[at]!.en)).slice(0, Math.ceil(count / 2));
  const queue = [...again, ...all.filter((at) => !again.includes(at))];
  const first = queue.findIndex((at) => words[at]!.spell);
  if (first > 0) queue.unshift(...queue.splice(first, 1));
  let turn = 0;
  const used = new Map<string, number>();
  const pick = (name: string, asks: readonly WordAsk[]): WordAsk => {
    const at = used.get(name) ?? Math.floor(random() * asks.length);
    used.set(name, at + 1);
    return asks[at % asks.length]!;
  };
  let write = true;
  return () => {
    const at = queue[turn++ % queue.length]!;
    const asks = wordAsks(words, at, listen);
    const writing = asks.read.length === 0 || (asks.write.length > 0 && write);
    if (asks.write.length > 0) write = !write;
    return wordQuestion(words, at, writing ? pick('write', asks.write) : pick('read', asks.read), random, listen);
  };
}

export function sentenceSource({ sentences = [], listen = true }: EnglishSources, random: Random): (() => Question) | null {
  const usable = sentences.flatMap((_, at) => (sentenceAsks(sentences, at, listen).length > 0 ? [at] : []));
  if (usable.length === 0) return null;
  const queue = shuffle(random, usable);
  let turn = 0;
  const start = Math.floor(random() * 3);
  return () => {
    const at = queue[turn % queue.length]!;
    const asks = sentenceAsks(sentences, at, listen);
    return sentenceQuestion(sentences, at, asks[(start + turn++) % asks.length]!, random);
  };
}

/** 做错以后，同一个词、同一句话换一种问法；只有一种问法的，再考一次 */
export function askAgain({ words = [], sentences = [], listen = true }: EnglishSources, wrong: Question, random: Random): Question | undefined {
  const { source } = wrong;
  const another = <T>(make: (ask: T) => Question, asks: readonly T[]) => {
    const all = asks.map(make);
    const fresh = all.filter(({ prompt }) => prompt !== wrong.prompt);
    return shuffle(random, fresh.length > 0 ? fresh : all)[0];
  };
  if (source && 'word' in source && words[source.word]) {
    const { read, write } = wordAsks(words, source.word, listen);
    return another((ask) => wordQuestion(words, source.word, ask, random, listen), isTyped(wrong) || read.length === 0 ? write : read);
  }
  if (source && 'sentence' in source && sentences[source.sentence]) {
    return another((ask) => sentenceQuestion(sentences, source.sentence, ask, random), sentenceAsks(sentences, source.sentence, listen));
  }
  return undefined;
}

const spoken = (text: string) => loose(text).replace(/[.,?!]/g, '').split(/\s+/).filter(Boolean);

/** “又高又壮”先说哪个都行：and、or 两边的词换过来也算对 */
function sameOrder(words: readonly string[], right: readonly string[]): boolean {
  if (words.join(' ') === right.join(' ')) return true;
  return right.some((word, i) => {
    if ((word !== 'and' && word !== 'or') || i === 0 || i === right.length - 1) return false;
    const swapped = [...right];
    [swapped[i - 1], swapped[i + 1]] = [right[i + 1]!, right[i - 1]!];
    return words.join(' ') === swapped.join(' ');
  });
}

/** 拼出来的词、排好的句子对不对。大小写不同也算对 */
export function judgeEnglish(question: Question, value: string): Option {
  const right = question.options.find((option) => option.correct)!;
  const correct = question.tiles ? sameOrder(spoken(value), spoken(right.value)) : loose(value) === loose(right.value);
  return correct ? right : { value, correct: false };
}

/** 一道题的要求写成一句话：听的、拼的、排的把页面上另外显示的也写进去，错题和打印时才看得懂 */
export function askedText({ prompt, say, letters: mask, tiles, cloze, write }: Pick<Question, 'prompt' | 'say' | 'letters' | 'tiles' | 'cloze' | 'write'>): string {
  // 读的词里有要写的字，不能写出来
  if (write !== undefined) return prompt;
  // 挖空的句子写出来；整句都要填的，题干已经说清楚了
  if (cloze !== undefined && !cloze.includes('\n')) return /\p{L}/u.test(cloze) ? `${prompt}（${cloze.replaceAll('_', '＿')}）` : prompt;
  if (mask !== undefined) return `${prompt}（${mask}）`;
  if (tiles) return `${prompt}（${tiles.join(' / ')}）`;
  return say !== undefined && !prompt.includes(say) ? `${prompt}（读的是 ${say}）` : prompt;
}
