import { expect, it } from 'vitest';
import { readSentences, readWords, sentencesText, wordsText, type Word } from '../src/index.ts';

const words: Word[] = [
  { en: 'clever', zh: '聪明的', ipa: 'ˈklevə(r)', example: { en: 'My dog is clever.', zh: '我的狗很聪明。' }, spell: true, gap: 'er' },
  { en: 'jump rope', zh: '（会）跳绳' },
];

it('写成文字再读回来，和原来一样；例句和补哪几个字母照旧', () => {
  expect(wordsText(words)).toBe('*clever /ˈklevə(r)/ 聪明的\njump rope （会）跳绳');
  expect(readWords(wordsText(words), words)).toEqual({ words, problem: null });
  const sentences = [{ en: "What's he like?", zh: '他是什么样的人？' }, { en: 'He is tall.', zh: '他个子高。' }];
  expect(readSentences(sentencesText(sentences))).toEqual({ sentences, problem: null });
});

it('各种写法都认：等号、冒号、全角星号；空行跳过', () => {
  expect(readWords('＊cat = 猫\n\n dog：狗\nhard-working 勤奋的').words).toEqual([
    { en: 'cat', zh: '猫', spell: true }, { en: 'dog', zh: '狗' }, { en: 'hard-working', zh: '勤奋的' },
  ]);
});

it('写得不对，说明是第几行', () => {
  expect(readWords('cat 猫\ndog').problem).toContain('单词第 2 行');
  expect(readWords('猫 cat').problem).toContain('先写英文');
  expect(readWords('cat 猫\ncat 猫咪').problem).toContain('已经写过');
  expect(readWords('c4t 猫').problem).toContain('只能有字母');
  expect(readSentences('It is a cat.').problem).toContain('句子第 1 行');
});
