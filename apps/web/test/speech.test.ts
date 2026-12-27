import { expect, it } from 'vitest';
import { speakable, splitSpeech } from '../src/usecases/speech.ts';

it.each([
  ['9 − 5 = （ ）', '9 减 5 等于 几'],
  ['−3 + 5 = ？', '负3 加 5 等于 ？'],
  ['8 + (−4) = ？', '8 加 (负4) 等于 ？'],
  ['5 − (−3)', '5 减 (负3)'],
  ['正确答案是 −{1/2}', '正确答案是 负2分之1'],
  ['(3) − 5', '(3) 减 5'],
])('%s 读作“%s”', (text, spoken) => expect(speakable(text)).toBe(spoken));

it.each([
  ['“clever”是什么意思？', ['clever']],
  ["用 What's he like? 问别人是什么样的人", ["What's he like?"]],
  ['cm 和 kg 都是单位，pH 是 7', []],
  ['Tom is tall. He can play chess.', ['Tom is tall. He can play chess.']],
])('%s 里用英语的声音读的', (text, english) => {
  const parts = splitSpeech(text);
  expect(parts.filter((part) => part.english).map((part) => part.text)).toEqual(english);
  // 一个字都不丢
  expect(parts.map((part) => part.text).join('').replace(/[^\p{L}\p{N}]/gu, '')).toBe(text.replace(/[^\p{L}\p{N}]/gu, ''));
});
