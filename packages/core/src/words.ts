// 英语单词表和句子的写法：一行一个，先英文后中文。编辑页和 Excel 用同一种
import type { Sentence, Word } from './content.ts';

const lines = (written: string) => written.split('\n').map((line) => line.trim()).filter(Boolean);
/** 中文从哪里开始：第一个汉字，或者它前面的括号 */
const CHINESE = /[（(“]?[\u4e00-\u9fff]/;

/** 一行拆成英文和中文；缺一样就是 null */
function split(line: string): Sentence | null {
  const at = line.search(CHINESE);
  if (at <= 0) return null;
  const en = line.slice(0, at).replace(/[\s=＝:：，、-]+$/, '');
  return /[A-Za-z]/.test(en) ? { en, zh: line.slice(at).trim() } : null;
}

export const wordsText = (words: readonly Word[] | undefined): string =>
  (words ?? []).map(({ en, zh, ipa, spell }) => `${spell ? '*' : ''}${en}${ipa ? ` /${ipa}/` : ''} ${zh}`).join('\n');

export const sentencesText = (sentences: readonly Sentence[] | undefined): string => (sentences ?? []).map(({ en, zh }) => `${en} ${zh}`).join('\n');

/**
 * 读家长写的单词表，如“*clever /ˈklevə(r)/ 聪明的”。带 * 的要会拼，音标可以不写。
 * before 是原来的，英文没变的词，例句这些表里不写的照旧。写得不对时说明是第几行
 */
export function readWords(written: string, before: readonly Word[] = []): { words: Word[]; problem: string | null } {
  const words: Word[] = [];
  for (const line of lines(written)) {
    const where = `单词第 ${words.length + 1} 行`;
    const ipa = /\/([^/]+)\//.exec(line)?.[1]?.trim();
    const found = split(line.replace(/^[*＊]\s*/, '').replace(/\/[^/]+\//, ' '));
    if (!found) return { words, problem: `${where}要先写英文，再写中文，如“clever 聪明的”` };
    if (/[^A-Za-z' -]/.test(found.en.replace(/’/g, "'"))) return { words, problem: `${where}的英文只能有字母、空格、连字符和撇号：${found.en}` };
    const en = found.en.replace(/\s+/g, ' ');
    if (words.some((word) => word.en === en)) return { words, problem: `${where}“${en}”前面已经写过了` };
    const { example, gap } = before.find((word) => word.en === en) ?? {};
    words.push({ en, zh: found.zh, ...(ipa && { ipa }), ...(example && { example }), ...(/^[*＊]/.test(line) && { spell: true as const }), ...(gap && { gap }) });
  }
  return { words, problem: null };
}

/** 读家长写的句子，如“What's he like? 他是什么样的人？” */
export function readSentences(written: string): { sentences: Sentence[]; problem: string | null } {
  const sentences: Sentence[] = [];
  for (const line of lines(written)) {
    const found = split(line);
    const where = `句子第 ${sentences.length + 1} 行`;
    if (!found) return { sentences, problem: `${where}要先写英文，再写中文` };
    if (sentences.some(({ en }) => en === found.en)) return { sentences, problem: `${where}和前面的一句一样` };
    sentences.push(found);
  }
  return { sentences, problem: null };
}
