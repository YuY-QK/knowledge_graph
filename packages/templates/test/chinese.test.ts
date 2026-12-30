import type { Hanzi, Phrase, Question, Recite } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { askedText, charQuestion, fillCloze, generateQuestions, isTyped, judgeCloze, judgeWritten, lineAsks, lineQuestion, partAt, phraseAsks, phraseQuestion, similarQuestion } from '../src/index.ts';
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

describe('长文一段一段背', () => {
  const long: Recite = {
    title: '古人谈读书', author: '孔子、朱熹',
    lines: [
      { text: '敏而好学，', means: '聪敏又爱学，', part: '《论语》' }, { text: '不耻下问。', means: '向不如自己的人请教也不觉得丢脸。' },
      { text: '余尝谓，读书有三到，', means: '我曾经说，读书有三到，', part: '朱熹《训学斋规》' }, { text: '谓心到，眼到，口到。', means: '叫作心到、眼到、口到。' },
      { text: '心不在此，', means: '心思不在书上，' }, { text: '则眼不看仔细。', means: '眼睛就看不仔细。' }, { text: '三到之中，心到最急，必须先做到。', means: '三到里心到最要紧，', gap: '心到' },
    ],
  };
  it('认得出每一句在哪一段', () => {
    expect([partAt(long, 1), partAt(long, 4), partAt(recite, 2)]).toEqual([{ name: '《论语》', from: 0, to: 2 }, { name: '朱熹《训学斋规》', from: 2, to: 7 }, { name: '《示儿》', from: 0, to: 4 }]);
  });
  it('上下句、排顺序不跨段；太长的句子只挖几个字', () => {
    expect(long.lines.map((_, at) => lineAsks(long, at))).toEqual([['before', 'means'], ['next', 'means'], ['before', 'means', 'order'], ['next', 'before', 'means'], ['next', 'before', 'means'], ['next', 'before', 'means'], ['gap', 'means']]);
    const order = lineQuestion(long, 2, 'order', seeded(1));
    expect(order.prompt).toBe('把朱熹《训学斋规》里这几个句子排好顺序。');
    expect(order.tiles).toHaveLength(4);
    expect(right(order)).toBe('余尝谓，读书有三到，谓心到，眼到，口到。心不在此，则眼不看仔细。');
  });
});

describe('词语', () => {
  const phrases: Phrase[] = [
    { text: '欣赏', pinyin: 'xīn shǎng', means: '享受美好的东西，感到快乐', near: '观赏', against: '讨厌' }, { text: '便宜', pinyin: 'pián yi', means: '价钱低', against: '昂贵' },
    { text: '吩咐', pinyin: 'fēn fù', means: '口头让别人去做事', near: '嘱咐' }, { text: '爱慕', pinyin: 'ài mù', means: '喜欢，又很羡慕' },
  ];
  it('有近义词、反义词才考，选项不重复，反义词混在近义词的选项里', () => {
    expect(phrases.map(phraseAsks)).toEqual([['means', 'word', 'near', 'against'], ['means', 'word', 'against'], ['means', 'word', 'near'], ['means', 'word']]);
    for (const seed of seeds) {
      for (const [at, one] of phrases.entries()) {
        for (const ask of phraseAsks(one)) {
          const { options } = phraseQuestion(phrases, at, ask, seeded(seed));
          expect(new Set(options.map(({ value }) => value)).size).toBe(options.length);
          expect(options.length).toBe(4);
        }
      }
      expect(phraseQuestion(phrases, 0, 'near', seeded(seed)).options.map(({ value }) => value)).toContain('讨厌');
    }
  });
  it('错过的先考，做错了换一种问法再考这个词', () => {
    for (const seed of seeds) {
      expect(quiz({ phrases, missed: ['爱慕'] }, seed, 2).map(({ source }) => (source as { phrase: number }).phrase)).toContain(3);
      const wrong = phraseQuestion(phrases, 3, 'means', seeded(seed));
      expect(similarQuestion({ quizzes: [], phrases }, wrong, [wrong], seeded(seed))).toMatchObject({ prompt: '哪个词的意思是“喜欢，又很羡慕”？', source: { phrase: 3 } });
    }
  });
});
