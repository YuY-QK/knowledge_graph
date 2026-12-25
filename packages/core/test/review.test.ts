import { describe, expect, it } from 'vitest';
import {
  applyChange, assignTasks, buildGraph, causeCounts, createKidView, finishParts, foldProgress, interleave, markCause, mixedPool, pickToday, readFamily,
  recordMistake, saveKid, type ActionContext, type Change, type LocalRecord, type NodeDoc, type OpenMistake, type Progress, type QuizPart,
} from '../src/index.ts';

const node = (id: string, requires: string[] = []): NodeDoc => ({
  id, title: id, book: { grade: 1, term: 1 }, requires, summary: '', example: '', keyPoints: [], quizzes: [],
});
const graph = buildGraph([node('a'), node('b', ['a']), node('c', ['b']), node('d'), node('e'), node('f'), node('g')], []);
const DAY = 86_400_000;

/** level：-1 没学；daysAgo 是几天前点亮的 */
function look(stars: Record<string, [level: number, daysAgo: number]>, mistakes: OpenMistake[] = []) {
  const progress = new Map<string, Progress>();
  for (const [id, [level, daysAgo]] of Object.entries(stars)) progress.set(id, { learned: level >= 0, level: Math.max(0, level), last: -daysAgo * DAY, lastDay: '' });
  return createKidView({ graph, grade: 1, progress, mistakes, pace: 'std', now: 0 });
}
const all = () => true;

describe('混合复习考哪几个', () => {
  it('变暗、快变暗、有错题的才算；待点亮又没错题的、还亮得好好的、没学的不算', () => {
    const view = look({ a: [1, 9], b: [1, 1.8], c: [0, 0], d: [3, 0], e: [0, 0] }, [{ node: 'e' }, { node: 'g' }]);
    expect(mixedPool(view, [], all)).toEqual(['a', 'e', 'b']);
  });
  it('家长布置了两个以上，就只做布置的，亮着的、待点亮的也算；没学的不放', () => {
    const view = look({ a: [1, 9], c: [0, 0], d: [3, 0] });
    expect(mixedPool(view, ['d', 'c', 'f', 'd'], all)).toEqual(['d', 'c']);
  });
  it('只布置了一个，它排在最前，再往下补', () => {
    expect(mixedPool(look({ a: [1, 9], d: [3, 0] }), ['d', 'f'], all)).toEqual(['d', 'a']);
  });
  it('没有题的不放', () => {
    expect(mixedPool(look({ a: [1, 9], d: [1, 9] }), ['a'], (id) => id !== 'a')).toEqual(['d']);
  });
  it('题轮着排，少的先用完', () => {
    expect(interleave([['a1', 'a2'], ['b1'], ['c1', 'c2']])).toEqual(['a1', 'b1', 'c1', 'a2', 'c2']);
    expect(interleave([])).toEqual([]);
  });
  it('一键布置：先勾学过的，加上已经布置的一共 5 个', () => {
    const item = (id: string, kind: 'dim' | 'unlearned') => ({ id, score: 1, reasons: [kind === 'dim' ? { kind, daysOver: 1 } : { kind }] });
    const list = [item('a', 'dim'), item('b', 'unlearned'), ...['c', 'd', 'e', 'f', 'g'].map((id) => item(id, 'dim'))];
    expect(pickToday(list, 0)).toEqual(['a', 'c', 'd', 'e', 'f']);
    expect(pickToday(list, 3)).toEqual(['a', 'c']);
    expect(pickToday(list, 8)).toEqual([]);
  });
});

describe('待复习清单', () => {
  it('一样急的，后学的那一册在前', () => {
    const later = buildGraph([node('x'), { ...node('y'), book: { grade: 1, term: 2 } }], []);
    const dim = { learned: true, level: 1, last: -20 * DAY, lastDay: '' };
    const view = createKidView({ graph: later, grade: 1, progress: new Map([['x', dim], ['y', dim]]), mistakes: [], pace: 'std', now: 0 });
    expect(view.reviewList().map(({ id }) => id)).toEqual(['y', 'x']);
  });
});

describe('错因', () => {
  it('算错、看错的不拿来找根源，在清单里分数减半', () => {
    const stars = { a: [0, 0], b: [0, 0], c: [2, 0] } as const;
    const lost = look({ ...stars } as never, [{ node: 'c', root: 'a' }, { node: 'c' }]);
    const slip = look({ ...stars } as never, [{ node: 'c', root: 'a', careless: true }, { node: 'c', careless: true }]);
    const reason = (view: typeof lost, id: string) => view.roots('c').find((one) => one.id === id)!.reasons.map(({ kind }) => kind);
    expect(reason(lost, 'a')).toEqual(['hinted', 'ready']);
    expect(reason(slip, 'a')).toEqual(['ready']);
    const listed = (view: typeof lost) => view.reviewList().find(({ id }) => id === 'c');
    expect(listed(lost)).toMatchObject({ score: 4, reasons: [{ kind: 'mistakes', count: 2, careless: 0 }] });
    expect(listed(slip)).toMatchObject({ score: 2, reasons: [{ kind: 'mistakes', count: 2, careless: 2 }] });
    const rootOf = (view: typeof lost) => view.reviewList().some(({ reasons }) => reasons.some(({ kind }) => kind === 'rootOf'));
    expect([rootOf(lost), rootOf(slip)]).toEqual([true, false]);
    // 星星上的错题数照样算
    expect(slip.openMistakes('c')).toBe(2);
  });
  it('前面的知识点里，算错、看错的错题不加分', () => {
    const roots = (careless: boolean) => look({ a: [3, 0], b: [3, 0] }, [{ node: 'a', careless }]).roots('b');
    expect(roots(false)).toMatchObject([{ id: 'a', score: 2 }]);
    expect(roots(true)).toEqual([]);
  });
});

function device() {
  const records = new Map<string, LocalRecord>();
  let n = 0;
  const ctx = (now = 1000, day = '2026-12-24'): ActionContext => ({ now, day, newId: () => `id${n++}` });
  const write = (changes: Change[]) => {
    for (const change of changes) records.set(`${change.type}/${change.id}`, applyChange(records.get(`${change.type}/${change.id}`), change, { at: 1, device: 'd' }));
  };
  const family = () => readFamily(records.values());
  const { id: kid, changes } = saveKid(ctx(), family(), { name: '小明', grade: 1 });
  write(changes);
  return { ctx, write, family, kid };
}

describe('混合复习存结果', () => {
  const part = (node: string, more: Partial<QuizPart> = {}): QuizPart => ({ node, total: 2, right: 2, wrong: [], done: true, ...more });
  it('每个知识点分开算：都对的点亮并完成任务，错了没补上的不点亮，没答完的只记错题', () => {
    const d = device();
    d.write(assignTasks(d.ctx(), d.family(), ['a', 'b', 'c'].map((node) => ({ kid: d.kid, node, kind: 'quiz' as const }))));
    d.write(recordMistake(d.ctx(), { kid: d.kid, node: 'a', source: 'homework', text: '旧' }));
    const { passed, changes } = finishParts(d.ctx(2000), d.family(), d.kid, [
      part('a'),
      part('b', { right: 1, wrong: [{ text: '错', cause: 'slip' }] }),
      part('c', { right: 0, wrong: [{ text: '补对了', fixed: true }], done: false }),
    ]);
    expect(passed).toEqual(['a']);
    d.write(changes);
    const family = d.family();
    const progress = foldProgress(family.events);
    expect([...progress].map(([id, { level }]) => [id, level])).toEqual([['a', 1], ['b', 0]]);
    expect(family.tasks.map(({ node, doneAt }) => [node, doneAt])).toEqual([['a', 2000], ['b', 2000], ['c', null]]);
    expect(family.mistakes.map(({ node, cause, fixedAt }) => [node, cause, fixedAt])).toEqual([['a', null, 2000], ['b', 'slip', null], ['c', null, 2000]]);
  });
  it('再布置同样的不重复', () => {
    const d = device();
    const tasks = ['a', 'b'].map((node) => ({ kid: d.kid, node, kind: 'quiz' as const }));
    d.write(assignTasks(d.ctx(), d.family(), tasks.slice(0, 1)));
    expect(assignTasks(d.ctx(), d.family(), tasks)).toHaveLength(1);
  });
  it('错因能改、能去掉，没变就不写；按错因数个数', () => {
    const d = device();
    d.write(recordMistake(d.ctx(), { kid: d.kid, node: 'a', source: 'exam', text: 'x', cause: 'misread' }));
    d.write(recordMistake(d.ctx(5), { kid: d.kid, node: 'a', source: 'exam', text: '早先的' }));
    const { id } = d.family().mistakes.find(({ text }) => text === 'x')!;
    expect(markCause(d.family(), id, 'misread')).toEqual([]);
    expect(causeCounts(d.family().mistakes, d.kid, 100)).toEqual({ lost: 0, slip: 0, misread: 1, none: 0 });
    d.write(markCause(d.family(), id, null));
    expect(causeCounts(d.family().mistakes, d.kid, 0)).toEqual({ lost: 0, slip: 0, misread: 0, none: 2 });
  });
});
