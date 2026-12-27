import type { Question, Sentence, Word } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { askedText, gapMask, generateQuestions, isTyped, judgeEnglish, sentenceQuestion, similarQuestion, wordAsks, wordQuestion } from '../src/index.ts';
import { seeded } from './support.ts';

const words: Word[] = [
  { en: 'clever', zh: '聪明的', spell: true }, { en: 'hard-working', zh: '勤奋的', spell: true }, { en: 'rain', zh: '雨', spell: true, gap: 'ai' },
  { en: 'team', zh: '队' }, { en: 'him', zh: '他' }, { en: 'player', zh: '运动员' },
];
const sentences: Sentence[] = [
  { en: "He's tall and strong.", zh: '他又高又壮。' }, { en: 'What can you do?', zh: '你会做什么？' }, { en: 'I can dance.', zh: '我会跳舞。' }, { en: 'Thank you!', zh: '谢谢你！' },
];
const quiz = (sources: object, seed: number, count = 6) => generateQuestions({ quizzes: [], count, random: seeded(seed), ...sources }).questions;
const seeds = Array.from({ length: 40 }, (_, i) => i);

describe('单词', () => {
  it('补哪几个字母：写明的，最长的一串元音，或者中间两个', () => {
    expect([gapMask(words[2]!), gapMask({ en: 'team' }), gapMask({ en: 'him' })]).toEqual(['r__n', 't__m', 'h__']);
  });

  it('要会拼的认和写都考，其他的只考认；一组里不重复考同一个词', () => {
    for (const seed of seeds) {
      const questions = quiz({ words }, seed);
      const at = questions.map(({ source }) => (source as { word: number }).word);
      expect(new Set(at).size).toBe(6);
      for (const question of questions) if (question.letters !== undefined) expect(words[(question.source as { word: number }).word]!.spell).toBe(true);
      expect(questions.some(isTyped)).toBe(true);
      expect(questions.some((question) => !isTyped(question))).toBe(true);
    }
  });

  it('写好的题占一半时，也一定有要拼的', () => {
    const own = Array.from({ length: 6 }, (_, i) => ({ prompt: `第 ${i} 题`, answer: 'a', wrong: ['b', 'c'] }));
    for (const seed of seeds) expect(quiz({ words, own }, seed).some(isTyped)).toBe(true);
  });

  it('错过的先考', () => {
    for (const seed of seeds) {
      const at = quiz({ words, missed: ['him', 'rain'] }, seed, 4).map(({ source }) => (source as { word: number }).word);
      expect(at).toEqual(expect.arrayContaining([2, 4]));
    }
  });

  it('读不了英语的设备，不出要听的，也不带要读的', () => {
    for (const seed of seeds) expect(quiz({ words, sentences, listen: false }, seed, 8).every(({ say }) => say === undefined)).toBe(true);
  });

  it('只有一个词，也考得了', () => expect(quiz({ words: [{ en: 'cat', zh: '猫' }] }, 1, 1)[0]!.letters).toContain('_'));

  it('意思一样的词不能当错误选项', () => {
    const twins = [...words, { en: 'smart', zh: '聪明的' }];
    for (const seed of seeds) {
      const { options } = wordQuestion(twins, 0, 'english', seeded(seed), true);
      expect(options.map(({ value }) => value)).not.toContain('smart');
    }
  });

  it('做错了，同一个词换一种问法', () => {
    const wrong = wordQuestion(words, 0, 'gap', seeded(1), true);
    const next = similarQuestion({ quizzes: [], words }, wrong, [wrong], seeded(2))!;
    expect(next.source).toEqual({ word: 0 });
    expect(next.prompt).toBe('拼出这个单词：聪明的');
    expect(wordAsks(words, 3, true).write).toEqual([]);
  });
});

describe('怎么判', () => {
  const judge = (question: Question, value: string) => judgeEnglish(question, value).correct;
  it('拼单词：大小写不计，差一个字母就不对', () => {
    const question = wordQuestion(words, 1, 'spell', seeded(1), true);
    expect(question.letters).toBe('____-_______');
    expect([judge(question, 'Hard-working'), judge(question, 'hard-warking')]).toEqual([true, false]);
  });

  it('连词成句：and 两边的换过来也对，别的顺序不行', () => {
    const question = sentenceQuestion(sentences, 0, 'order', seeded(1));
    expect(question.tiles!.join(' ')).not.toBe("He's tall and strong");
    expect([judge(question, "He's strong and tall."), judge(question, "tall He's and strong.")]).toEqual([true, false]);
  });
});

it('错题里写明听的、拼的、排的是什么', () => {
  expect(askedText(wordQuestion(words, 3, 'hear', seeded(1), true))).toContain('读的是 team');
  expect(askedText(wordQuestion(words, 2, 'gap', seeded(1), true))).toBe('把单词补完整：雨（r__n）');
  expect(askedText(sentenceQuestion(sentences, 2, 'order', seeded(1)))).toMatch(/^连词成句：我会跳舞。（.+ \/ .+ \/ .+）$/);
});
