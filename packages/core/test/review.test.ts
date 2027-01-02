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
  it('今天轮到的、有错题的才算；快到时间的、待点亮又没错题的、还亮得好好的、没学的不算', () => {
    const view = look({ a: [1, 9], b: [1, 1.8], c: [0, 0], d: [3, 0], e: [0, 0] }, [{ node: 'e' }, { node: 'g' }]);
    expect(mixedPool(view, [], all)).toEqual(['a', 'e']);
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

describe('今天复习哪几颗', () => {
  const NOW = 100 * DAY;
  const wide = buildGraph([...Array.from({ length: 30 }, (_, i) => node(`n${i}`)), { ...node('late'), book: { grade: 1, term: 2 } }, node('root'), node('hard', ['root'])], []);
  type Star = Partial<Progress> & { ago: number };
  const made = (stars: Record<string, Star>) =>
    new Map<string, Progress>(Object.entries(stars).map(([id, { ago, ...more }]) => [id, { learned: true, level: 1, last: NOW - ago * DAY, lastDay: '', ...more }]));
  const view = (stars: Record<string, Star>, more: Partial<Parameters<typeof createKidView>[0]> = {}) =>
    createKidView({ graph: wide, grade: 1, progress: made(stars), mistakes: [], pace: 'std', now: NOW, ...more });
  const many = (star: Star, count = 30) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`n${i}`, star]));

  it('到时间的再多，一天也只有 3 颗，别的照样亮着排队', () => {
    const look = view(many({ ago: 90 }));
    expect(look.today).toHaveLength(3);
    const states = look.visible.filter((id) => id.startsWith('n')).map((id) => look.star(id));
    expect(states.filter(({ state }) => state === 'dim')).toHaveLength(3);
    expect(states.filter((star) => star.state === 'lit' && star.queued)).toHaveLength(27);
    expect(look.reviewList()).toHaveLength(3);
    expect([view(many({ ago: 90 }), { pace: 'fast' }).today.length, view(many({ ago: 90 }), { pace: 'slow' }).today.length]).toEqual([5, 2]);
  });
  it('错题找到的根源先来，再是超得最多的：刚学的晚几天，比记牢的晚几天急', () => {
    const stars = { root: { ago: 3 }, hard: { ago: 0 }, n1: { ago: 8 }, n2: { level: 5, ago: 90 }, n3: { level: 2, ago: 11 } };
    expect(view(stars, { mistakes: [{ node: 'hard', root: 'root' }] }).today).toEqual(['root', 'n1', 'n3']);
    expect(view(stars).today).toEqual(['n1', 'n3', 'root']);
  });
  it('家长标记点亮的，自己的复习排不满才抽查一颗，后学的先来', () => {
    const marked = { ...many({ level: 5, ago: 90, marked: true }, 20), late: { level: 5, ago: 90, marked: true } } as const;
    expect(view(marked).today).toEqual(['late']);
    expect(view({ ...marked, n20: { ago: 9 }, n21: { ago: 8 } }).today).toEqual(['n20', 'n21', 'late']);
    expect(view({ ...marked, n20: { ago: 9 }, n21: { ago: 8 }, n22: { ago: 7 } }).today).toEqual(['n20', 'n21', 'n22']);
  });
  it('没有题的不占位置', () => {
    expect(view(many({ ago: 90 }, 5), { usable: (id) => id === 'n4' }).today).toEqual(['n4']);
  });
  it('一早就定好：傍晚才到时间的一早就在；复习完一颗不补，做错了、订正了也不换', () => {
    const before = made({ ...many({ ago: 9 }, 2), n5: { ago: 1.6 }, n6: { ago: 1.5, level: 1 }, n7: { ago: 1 } });
    const morning = { progress: before, mistakes: [], end: NOW + DAY / 2 };
    const at = (now: Map<string, Progress>, mistakes: OpenMistake[] = []) => view({}, { progress: now, mistakes, morning });
    const first = at(before);
    expect(first.today).toEqual(['n0', 'n1', 'n5']);
    expect(first.star('n5')).toEqual({ state: 'dim', daysOver: 0 });
    const passed = new Map(before).set('n0', { ...before.get('n0')!, level: 2, last: NOW });
    expect(at(passed).today).toEqual(['n1', 'n5']);
    expect(at(passed).star('n0')).toMatchObject({ state: 'lit', daysLeft: 5 });
    const missed = new Map(before).set('n0', { ...before.get('n0')!, missedDay: 'x' });
    expect(at(missed, [{ node: 'n0' }]).today).toEqual(['n0', 'n1', 'n5']);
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
