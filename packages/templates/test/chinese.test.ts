import type { Hanzi, Question, Recite } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { askedText, charQuestion, fillCloze, generateQuestions, isTyped, judgeCloze, judgeWritten, lineAsks, lineQuestion, similarQuestion } from '../src/index.ts';
import { seeded } from './support.ts';

const chars: Hanzi[] = [
  { char: '祭', pinyin: 'jì', word: '家祭', near: ['蔡', '察'], tip: '下面是“示”。' }, { char: '乃', pinyin: 'nǎi', word: '乃翁', near: [] },
  { char: '哀', pinyin: 'āi', word: '悲哀', near: ['衰'] }, { char: '杭', pinyin: 'háng', word: '杭州', near: ['航', '抗'] },
];
const recite: Recite = {
  title: '示儿', author: '宋　陆游',
  lines: [
    { text: '死去元知万事空，', means: '本来就知道，人死了什么都没有。', gap: '元知', near: '原' }, { text: '但悲不见九州同。', means: '只是伤心，看不到国家统一。', gap: '九州', near: '洲' },
    { text: '王师北定中原日，', means: '等到军队收复中原的那一天，' }, { text: '家祭无忘告乃翁。', means: '祭祀祖先时，别忘了告诉我。', gap: '无忘', near: '勿' },
  ],
};
const seeds = Array.from({ length: 40 }, (_, i) => i);
const quiz = (sources: object, seed: number, count = 6) => generateQuestions({ quizzes: [], count, random: seeded(seed), ...sources }).questions;
const charOf = ({ source }: Question) => chars[(source as { char: number }).char]!.char;
const right = ({ options }: Question) => options.find(({ correct }) => correct)!.value;

describe('要会写的字', () => {
  it('大多要自己写；一组里先把每个字都考到', () => {
    for (const seed of seeds) {
      const questions = quiz({ chars }, seed, 4);
      expect(new Set(questions.map(charOf)).size).toBe(4);
      expect(questions.filter(({ write }) => write !== undefined).length).toBeGreaterThanOrEqual(3);
    }
  });
  it('错过的先考，而且要写', () => {
    for (const seed of seeds) expect(quiz({ chars, missed: ['哀'] }, seed, 2).filter(({ write }) => write === '哀')).toHaveLength(1);
  });
  it('题目里看不到要写的字，打印时也看不到读的是什么', () => {
    const question = charQuestion(chars, 0, 'write', seeded(1));
    expect(question).toMatchObject({ prompt: '看拼音，把缺的字写出来：家（jì）', say: '家祭', write: '祭' });
    expect(isTyped(question)).toBe(true);
    expect(askedText(question)).toBe(question.prompt);
  });
  it('要提示才写对、没想起来，都算没写对；再考还是写它', () => {
    const question = charQuestion(chars, 0, 'pick', seeded(1));
    expect([judgeWritten(question, 'right').correct, judgeWritten(question, 'helped').correct, judgeWritten(question, 'forgot').correct]).toEqual([true, false, false]);
    expect(similarQuestion({ quizzes: [], chars }, question, [question], seeded(2))!.write).toBe('祭');
  });
});

describe('要背的诗文', () => {
  const all = (seed: number) => recite.lines.flatMap((_, at) => lineAsks(recite, at).map((ask) => lineQuestion(recite, at, ask, seeded(seed))));

  it('第一句不问上一句是什么的下一句，最后一句不问上一句；没写挖哪里就不挖空', () => {
    expect(recite.lines.map((_, at) => lineAsks(recite, at))).toEqual([
      ['gap', 'before', 'means', 'order'], ['next', 'gap', 'before', 'means'], ['next', 'before', 'means'], ['next', 'gap', 'means'],
    ]);
  });
  it('每道填空都填得对，混进来的字句子里没有', () => {
    for (const seed of seeds) {
      for (const question of all(seed)) {
        if (question.cloze === undefined) continue;
        const left = [...question.tiles!];
        const answer = right(question);
        const need = question.cloze.includes('\n') ? recite.lines.map(({ text }) => text) : [...question.cloze].flatMap((char, i) => (char === '_' ? [answer[i]!] : []));
        for (const one of need) left.splice(left.indexOf(one), 1);
        expect(judgeCloze(question, need).correct).toBe(true);
        expect(judgeCloze(question, [...need].reverse()).correct).toBe(need.join('') === [...need].reverse().join(''));
        expect(left.filter((one) => answer.includes(one))).toEqual([]);
      }
    }
  });
  it('容易写错的字一定混在里面', () => {
    for (const seed of seeds) expect(lineQuestion(recite, 0, 'gap', seeded(seed)).tiles).toContain('原');
  });
  it('记进错题时写得出挖了哪里', () => {
    expect(askedText(lineQuestion(recite, 1, 'gap', seeded(1)))).toBe('把《示儿》的这一句补完整。（但悲不见＿＿同。）');
    expect(askedText(lineQuestion(recite, 1, 'next', seeded(1)))).toBe('“死去元知万事空”的下一句是什么？');
    expect(fillCloze('_\n_', ['甲，', '乙。'])).toBe('甲，乙。');
  });
  it('做错了，同一句换一种问法', () => {
    for (const seed of seeds) {
      for (const wrong of all(seed)) {
        const again = similarQuestion({ quizzes: [], recite }, wrong, [wrong], seeded(seed))!;
        expect(again.source).toEqual(wrong.source);
        expect(again.prompt).not.toBe(wrong.prompt);
      }
    }
  });
  it('错过的句子先考', () => {
    for (const seed of seeds) {
      const lines = quiz({ recite, missed: [recite.lines[2]!.text] }, seed, 2).map(({ source }) => (source as { line: number }).line);
      expect(lines).toContain(2);
    }
  });
});
