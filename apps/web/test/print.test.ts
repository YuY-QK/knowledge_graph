import { buildGraph, type Family, type GraphNode, type Mistake } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { mistakeGroups, printPractice, type PrintGroup } from '../src/usecases/family/print.ts';
import { describeWrong } from '../src/usecases/family/quiz.ts';
import { PRESET } from '../src/usecases/family/store.ts';

const graph = buildGraph(PRESET, []);
const DAY = 86_400_000;
const NOW = 100 * DAY;
const view = { roots: () => [{ id: 'add10', path: [], score: 1, reasons: [] }] };
const family = (mistakes: Partial<Mistake>[]) =>
  ({
    mistakes: mistakes.map((one, i) => ({ id: `m${i}`, kid: 'k', node: 'add9', source: 'quiz', text: '', root: null, cause: null, at: NOW - i * 1000, fixedAt: null, ...one })),
  }) as unknown as Family;
const groups = (mistakes: Partial<Mistake>[], scope = { days: null as number | null, fixed: false }) => mistakeGroups('k', family(mistakes), graph, view, scope, NOW);
const text = (prompt: string, mine = '1', answer = '2') => `${prompt}　选了 ${mine}，正确答案是 ${answer}`;

describe('打印哪些错题', () => {
  it('按知识点放在一起，最近错的在前；别的孩子的、订正过的、太早的不印', () => {
    const all = [
      { node: 'add9', text: text('甲'), at: NOW - DAY },
      { node: 'add10', text: text('乙'), at: NOW },
      { node: 'add9', text: text('丙'), at: NOW - 20 * DAY },
      { node: 'p012', text: text('丁'), fixedAt: NOW },
      { node: 'p014', text: text('戊'), kid: '别人' },
      { node: '没有这个', text: text('己') },
    ];
    expect(groups(all).map(({ node, mistakes }) => [node.id, mistakes.length])).toEqual([['add10', 1], ['add9', 2]]);
    expect(groups(all, { days: 7, fixed: true }).map(({ node, mistakes }) => [node.id, mistakes.length])).toEqual([['add10', 1], ['p012', 1], ['add9', 1]]);
    expect(groups(all)[0]!.roots).toEqual([graph.byId.get('add10')!.title]);
  });

  it('同一道题错几次只印一遍，错的答案都留着，错因用最近标的', () => {
    const [group] = groups([{ text: text('9 + 5 = ?', '13', '14') }, { text: text('9 + 5 = ?', '15', '14'), cause: 'slip' }, { text: text('9 + 5 = ?', '13', '14'), cause: 'lost' }]);
    expect(group!.mistakes).toMatchObject([{ prompt: '9 + 5 = ?', mine: ['13', '15'], answer: '14', times: 3, cause: 'slip' }]);
  });

  it('家长记的：没写题目的各留一个位置，没有答案', () => {
    const [group] = groups([{ source: 'homework', text: '' }, { source: 'exam', text: '' }, { source: 'note', text: '13 − 5 写成了 9' }]);
    expect(group!.mistakes.map(({ prompt, answer, mine }) => [prompt, answer, mine])).toEqual([['', null, []], ['', null, []], ['13 − 5 写成了 9', null, []]]);
  });
});

describe('原题的样子', () => {
  it('做错时存下题目、选项和图；自己填的不存选项', () => {
    const question = { prompt: '{1/2} 和 {1/3} 哪个大？', figure: 'f1', options: [{ value: '{1/2}', correct: true }, { value: '{1/3}', correct: false, hint: '再想想' }] };
    const { asked, text: said } = describeWrong(question, question.options[1]!);
    expect(asked).toEqual({ prompt: question.prompt, figure: 'f1', options: [{ value: '{1/2}' }, { value: '{1/3}' }] });
    expect(describeWrong({ ...question, fill: true }, question.options[1]!).asked).toEqual({ prompt: question.prompt, figure: 'f1' });
    expect(groups([{ text: said, asked: asked! }])[0]!.mistakes[0]).toMatchObject({ prompt: question.prompt, asked, answer: '1/2', lostFigure: false });
  });

  it('早先只存了文字的：自带的固定题找得回图和选项，找不到的说明少了图', () => {
    const drawn = graph.nodes.flatMap((node) => node.given.map((one) => ({ node, one }))).filter(({ one }) => !one.vars && one.figure && one.wrong.length > 0);
    expect(drawn.length).toBeGreaterThan(10);
    for (const { node, one } of drawn) {
      const said = describeWrong({ prompt: one.prompt, figure: one.figure!, options: [{ value: one.answer, correct: true }] }, { value: one.wrong[0]!, correct: false }).text;
      const [found] = groups([{ node: node.id, text: said }])[0]!.mistakes;
      expect(found!.asked, one.id).toMatchObject({ prompt: one.prompt, figure: one.figure });
      expect(found!.asked!.options!.map(({ value }) => value).sort()).toEqual([one.answer, ...one.wrong].sort());
    }
    expect(groups([{ text: text('换过数的题（题里有图）') }])[0]!.mistakes[0]).toMatchObject({ prompt: '换过数的题', asked: null, lostFigure: true });
  });
});

describe('配的练习', () => {
  const group = (id: string, prompt = ''): PrintGroup => ({ ...groups([{ node: id, text: prompt && text(prompt) }])[0]!, roots: [] });

  it('不重复，也不和印出来的原题一样；不要就不配', () => {
    const wrong = group('add9', '9 + 5 = （ ）');
    for (let i = 0; i < 20; i++) {
      const prompts = printPractice(wrong, 6).map(({ prompt }) => prompt);
      expect(prompts).toHaveLength(6);
      expect(new Set(prompts).size).toBe(6);
      expect(prompts).not.toContain('9 + 5 = （ ）');
    }
    expect(printPractice(wrong, 0)).toEqual([]);
  });

  it('题目不够就有几道出几道，没有题的不配', () => {
    const { node, ...rest } = group('p014');
    const bare = (given: GraphNode['given']): PrintGroup => ({ ...rest, node: { ...node, quizzes: [], questions: [], given } });
    const fixed = node.given.filter(({ vars }) => !vars).slice(0, 2);
    expect(printPractice(bare(fixed), 4)).toHaveLength(2);
    expect(printPractice(bare([]), 4)).toEqual([]);
  });

  it('每个知识点都配得出，图和题目不一样才算两道', () => {
    for (const { id, title } of graph.nodes) expect(printPractice(group(id), 2).length, title).toBeGreaterThan(0);
  });
});
