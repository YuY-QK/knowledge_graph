import type { Question } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { answerPieces, boxCount, generateQuestions, judgeFill, quizTemplates } from '../src/index.ts';
import { autoWrongs } from '../src/wrongs.ts';
import { seeded } from './support.ts';

const ask = (right: string, wrong: string[] = [], part: Partial<Question> = {}): Question => ({
  prompt: '？', fill: true, options: [{ value: right, correct: true }, ...wrong.map((value) => ({ value, correct: false, hint: `错在${value}` }))], ...part,
});
const judge = (question: Question, ...typed: string[]) => {
  const result = judgeFill(question, typed);
  return 'again' in result ? result.again : result.option.correct;
};

describe('答案拆成空格', () => {
  it.each([
    ['12', ['#'], 1],
    ['−5', ['#'], 1],
    ['3……2', ['#', '……', '#'], 2],
    ['第 6 列第 1 行', ['第 ', '#', ' 列第 ', '#', ' 行'], 2],
    ['{3/4}', ['#'], 2],
    ['−{3/4}', ['#'], 2],
    ['1又{1/2}', ['#', '又', '#'], 3],
    ['(−3, 4)', ['(', '#', ', ', '#', ')'], 2],
    ['9−5', ['#', '−', '#'], 2],
    ['12 m2', ['#', ' m2'], 1],
  ])('%s', (answer, pieces, boxes) => {
    const found = answerPieces(ask(answer));
    expect(found.map((piece) => ('text' in piece ? piece.text : '#'))).toEqual(pieces);
    expect(boxCount(found)).toBe(boxes);
  });
});

describe('填得对不对', () => {
  it('相等的写法都算对', () => {
    expect(judge(ask('0.5'), '0.50')).toBe(true);
    expect(judge(ask('0.5'), '.5')).toBe(true);
    expect(judge(ask('7'), '07')).toBe(true);
    expect(judge(ask('−5'), '-5')).toBe(true);
    expect(judge(ask('−5'), '5')).toBe(false);
    expect(judge(ask('{1/2}'), '2', '4')).toBe(true);
    expect(judge(ask('−{1/2}'), '−1', '2')).toBe(true);
    expect(judge(ask('−{1/2}'), '1', '2')).toBe(false);
    expect(judge(ask('3……2'), '3', '2')).toBe(true);
    expect(judge(ask('3……2'), '2', '3')).toBe(false);
  });

  it('大小对、写法还差一点时，不算错，说一句怎么改', () => {
    expect(judge(ask('{1/2}', [], { lowest: true }), '2', '4')).toContain('约成最简');
    expect(judge(ask('{1/2}', [], { prompt: '约成最简分数' }), '2', '4')).toContain('约成最简');
    expect(judge(ask('{1/2}', [], { lowest: true }), '1', '2')).toBe(true);
    expect(judge(ask('{4/36}', [], { prompt: '把 {1/9} 化成分母是 36 的分数' }), '1', '9')).toContain('36');
    expect(judge(ask('10.0', ['10'], { prompt: '9.96，保留一位小数约是（ ）' }), '10')).toContain('一位小数');
    expect(judge(ask('10.0', ['10'], { prompt: '9.96，保留一位小数约是（ ）' }), '10.0')).toBe(true);
    expect(judge(ask('{1/2}'), '1', '0')).toContain('分母不能是 0');
    expect(judge(ask('{1/2}'), '0.5', '1')).toContain('整数');
  });

  it('和常见的错一样时，用它的提示', () => {
    expect(judgeFill(ask('12', ['35']), ['35'])).toEqual({ option: { value: '35', correct: false, hint: '错在35' } });
    expect(judgeFill(ask('12', ['35']), ['9'])).toEqual({ option: { value: '9', correct: false } });
  });
});

describe('自带的题型', () => {
  /** 每种问法都开着 */
  const make = (template: string, count = 40) => {
    const every = quizTemplates.get(template)!.params.flatMap((spec) => (spec.kind === 'multi' ? [[spec.key, spec.options.map(({ value }) => value)] as const] : []));
    const params = { ...Object.fromEntries(every), answer: 'fill' };
    return Array.from({ length: count }, (_, seed) => {
      const { questions, problems } = generateQuestions({ quizzes: [{ template, params }], count: 1, random: seeded(seed) });
      expect(problems).toEqual([]);
      return questions[0]!;
    });
  };

  it.each([...quizTemplates.keys()])('%s 能自己填，填正确答案算对', (id) => {
    const filled = make(id, 80).filter((question) => question.fill);
    expect(filled.length).toBeGreaterThan(0);
    for (const question of filled) {
      const right = question.options.find((option) => option.correct)!.value;
      const typed = [...right.matchAll(/\d+(?:\.\d+)?/g)].map((match) => match[0]);
      expect(judgeFill(question, typed)).toEqual({ option: expect.objectContaining({ value: right, correct: true }) });
      expect(question.prompt).not.toContain('下面哪');
    }
  });

  it('要从选项里挑、答案是文字的还是选', () => {
    for (const question of [...make('classify'), ...make('sequence'), ...make('algebra'), ...make('place-value')]) {
      const right = question.options.find((option) => option.correct)!.value;
      if (/下面哪/.test(question.prompt) || !/\d/.test(right) || /个[十一]|[a-z]/.test(right)) expect(question.fill, question.prompt).toBeUndefined();
    }
  });
});

describe('自己写的题', () => {
  it('也能让孩子自己填，固定的和变数的都行', () => {
    const own = [{ prompt: '3 + 4 = ？', answer: '7', wrong: [], fill: true }, { prompt: '[a] + 1 = ？', answer: '[a+1]', wrong: [], vars: 'a=1~9', fill: true }];
    const { questions } = generateQuestions({ quizzes: [], own, count: 4, random: seeded(3) });
    expect(questions.every((question) => question.fill)).toBe(true);
  });
});

it('自动配的错误答案里，分数和比没有 0', () => {
  for (const answer of ['{1/4}', '4 : 1']) {
    for (let seed = 0; seed < 40; seed++) expect(autoWrongs(answer, seeded(seed))!.join(' ')).not.toMatch(/(^|\D)0(\D|$)/);
  }
});
