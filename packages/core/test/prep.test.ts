import { describe, expect, it } from 'vitest';
import {
  afterClass, applyChange, assignPreps, buildGraph, cancelPrep, checkPrep, eraseKid, finishPrep, finishQuiz, foldProgress, markLearned, openPreps, planRoute, PREP_MEND,
  readFamily, resumeRoute, ROUTE_STEPS, saveKid, settle, starState, stepDone, subjectFamily, todayPrep,
  type ActionContext, type Change, type Family, type LocalRecord, type NodeDoc, type Prep, type RouteInput, type StarState, type Task,
} from '../src/index.ts';

const DAY = 86_400_000;
const node = (id: string, requires: string[] = [], grade = 2): NodeDoc => ({
  id, title: id, book: { grade, term: 1 }, requires, summary: '', example: '', keyPoints: [], quizzes: [],
});
/** 一年级 a → b，x 单独；二年级 b → c → d → e */
const graph = buildGraph([node('a', [], 1), node('b', ['a'], 1), node('x', [], 1), node('c', ['b', 'x']), node('d', ['c']), node('e', ['d'])], []);
const isToday = (at: number) => Math.floor(at / DAY) === 100;

function home() {
  let records = new Map<string, LocalRecord>();
  let n = 0;
  const me = {
    now: 100 * DAY,
    kid: '',
    get records() {
      return records;
    },
    get family(): Family {
      return readFamily(records.values());
    },
    ctx: (): ActionContext => ({ now: me.now, day: `d${Math.floor(me.now / DAY)}`, newId: () => `n${n++}` }),
    write(changes: Change[]) {
      for (const change of changes) {
        const key = `${change.type}/${change.id}`;
        records = new Map(records).set(key, applyChange(records.get(key), change, { at: me.now, device: 'x' }));
      }
      me.now += 1000;
    },
    star: (id: string): StarState => starState(foldProgress(me.family.events).get(id), 'std', me.now),
    preps: () => openPreps(me.family, graph, me.kid, me.star),
    assign: (...nodes: string[]) => me.write(assignPreps(me.ctx(), me.family, me.kid, nodes)),
    finish: (id: string, doubt = '') => me.write(finishPrep(me.ctx(), me.family, { kid: me.kid, node: id, doubt })),
  };
  const kid = saveKid(me.ctx(), me.family, { name: '小宝', grade: 2 });
  me.write(kid.changes);
  me.kid = kid.id;
  return me;
}

describe('布置预习、预习完、上完课', () => {
  it('按学的先后列出来，重复布置的只算一个', () => {
    const me = home();
    me.assign('e', 'c', 'c');
    me.assign('c', 'd');
    expect(me.preps().map((one) => one.node)).toEqual(['c', 'd', 'e']);
    expect(me.family.preps).toHaveLength(3);
  });

  it('预习完只记下哪里没看懂：星星不变，也没有学习记录、错题和任务', () => {
    const me = home();
    me.assign('c');
    me.finish('c', '  为什么要先通分 ');
    const { events, mistakes, tasks, preps } = me.family;
    expect([events, mistakes, tasks]).toEqual([[], [], []]);
    expect(preps[0]).toMatchObject({ doubt: '为什么要先通分', doneAt: me.now - 1000 });
    expect(me.star('c').state).toBe('unlearned');
  });

  it('再看一遍能改没看懂的，预习完的时间还是第一次的', () => {
    const me = home();
    me.assign('c');
    me.finish('c', '不懂');
    const first = me.family.preps[0]!.doneAt;
    me.finish('c');
    expect(me.family.preps[0]).toMatchObject({ doubt: '', doneAt: first });
  });

  it('上完课：变成待点亮，布置好做题，不再算预习；再点一次不重复', () => {
    const me = home();
    me.assign('c');
    me.write(afterClass(me.ctx(), me.family, { kid: me.kid, node: 'c', kind: 'quiz' }));
    expect(me.star('c').state).toBe('ready');
    expect(me.family.tasks).toMatchObject([{ node: 'c', kind: 'quiz', doneAt: null }]);
    expect(me.preps()).toEqual([]);
    expect(afterClass(me.ctx(), me.family, { kid: me.kid, node: 'c', kind: 'quiz' })).toEqual([]);
  });

  it('孩子自己点亮了，预习也就完了；家长改回没学，又列出来', () => {
    const me = home();
    me.assign('c');
    me.write(finishQuiz(me.ctx(), me.family, { kid: me.kid, node: 'c', total: 3, right: 3, wrong: [] }).changes);
    expect(me.preps()).toEqual([]);
    me.write(markLearned(me.ctx(), { id: me.kid, grade: 2 }, [{ node: 'c', nodeGrade: 2, learned: false }]));
    expect(me.preps()).toHaveLength(1);
  });

  it('两台设备各布置了一次：只列一个，做完一次就算，撤回时都撤掉', () => {
    const me = home();
    const family = me.family;
    me.write([...assignPreps(me.ctx(), family, me.kid, ['c']), ...assignPreps(me.ctx(), family, me.kid, ['c'])]);
    expect(me.family.preps).toHaveLength(2);
    expect(me.preps()).toHaveLength(1);
    me.finish('c', '不懂');
    expect(me.preps()).toMatchObject([{ doubt: '不懂' }]);
    me.write(cancelPrep(me.family, { kid: me.kid, node: 'c' }));
    expect(me.family.preps).toEqual([]);
  });

  it('藏起来的知识点不列；删除孩子时一起删', () => {
    const me = home();
    me.assign('c', 'd');
    const hidden = buildGraph([...graph.byId.values()].map(({ original }) => original!), [{ id: 'c', fields: {}, hidden: true }]);
    expect(openPreps(me.family, hidden, me.kid, me.star).map((one) => one.node)).toEqual(['d']);
    me.write(eraseKid(me.records.values(), me.kid));
    expect([...me.records.values()].filter((record) => record.type === 'prep' && !record.deleted)).toEqual([]);
  });

  it('按学科分开，换了编号的跟着换', () => {
    const me = home();
    me.assign('c');
    const two = buildGraph([node('c'), { ...node('s'), subject: 'science' }], []);
    expect(subjectFamily(me.family, two, 'math').preps).toHaveLength(1);
    expect(subjectFamily(me.family, two, 'science').preps).toHaveLength(0);
    expect(settle(me.family, { ...graph, idOf: new Map([['c', 'mine']]) }).preps[0]!.node).toBe('mine');
  });
});

describe('先查前面的牢不牢', () => {
  const lit: StarState = { state: 'lit', glow: 1, daysLeft: 9 };
  const ready: StarState = { state: 'ready' };
  const dim: StarState = { state: 'dim', daysOver: 2 };
  const check = (stars: Record<string, StarState>, nodes: string[], { planned = [] as string[], wrong = {} as Record<string, number>, on = graph } = {}) => {
    const { mend, together } = checkPrep(on, { star: (id) => stars[id] ?? { state: 'unlearned' }, openMistakes: (id) => wrong[id] ?? 0 }, nodes, planned);
    return { mend: mend.map(({ id, reasons }) => `${id}:${reasons.map(({ kind }) => kind).join('+')}`), together };
  };

  it('前面都亮着，就不用补；牢的前面不再往回翻', () => {
    expect(check({ b: lit, x: lit, a: ready }, ['c'])).toEqual({ mend: [], together: [] });
  });
  it('没点亮的、该复习的、排着队的、有错题的，都要先补', () => {
    expect(check({ b: ready, a: dim, x: { ...lit, glow: 0, queued: true } }, ['c'])).toEqual({ mend: ['a:dim', 'b:ready', 'x:dim'], together: [] });
    expect(check({ b: lit, x: lit }, ['c'], { wrong: { b: 2 } })).toEqual({ mend: ['b:mistakes'], together: [] });
  });
  it('前面几册没学过的算要补，同一册没学的建议一起预习', () => {
    expect(check({ b: lit }, ['d'])).toEqual({ mend: ['x:unlearned'], together: ['c'] });
  });
  it('一起挑的、已经布置了的，不再提', () => {
    expect(check({ b: lit, x: lit }, ['c', 'd'])).toEqual({ mend: [], together: [] });
    expect(check({ b: lit, x: lit }, ['e'], { planned: ['d'] })).toEqual({ mend: [], together: [] });
  });
  it(`最多先补 ${PREP_MEND} 个，离得近的先来`, () => {
    const line = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i, all) => node(id, i ? [all[i - 1]!] : [], i < 5 ? 1 : 2));
    const all = Object.fromEntries(line.map(({ id }) => [id, ready]));
    expect(check({ ...all, f: { state: 'unlearned' } }, ['f'], { on: buildGraph(line, []) }).mend).toEqual(['c:ready', 'd:ready', 'e:ready']);
  });
});

describe('排进今天的路线', () => {
  const prep = (id: string, doneAt: number | null = null): Prep => ({ id, kid: 'k', node: id, at: 0, doneAt, doubt: '' });
  it('一天一个：今天预习过的就是今天的，不再加', () => {
    expect(todayPrep([prep('c'), prep('d')], isToday)?.id).toBe('c');
    expect(todayPrep([prep('c', 99 * DAY), prep('d')], isToday)?.id).toBe('d');
    expect(todayPrep([prep('c'), prep('d', 100 * DAY + 5)], isToday)?.id).toBe('d');
    expect(todayPrep([prep('c', 99 * DAY)], isToday)).toBeUndefined();
  });

  const view: RouteInput['view'] = {
    visible: [...'abcde'], today: ['a'], daily: 3, star: (id) => (id === 'a' ? { state: 'dim', daysOver: 0 } : { state: 'unlearned' }),
    openMistakes: (id) => (id === 'b' ? 1 : 0), reviewList: () => [],
  };
  const tasks = (...nodes: string[]): Task[] => nodes.map((id) => ({ id: `t${id}`, kid: 'k', node: id, kind: 'explain', at: 0, doneAt: null }));
  const input = (more: Partial<RouteInput> = {}) => ({
    view, tasks: [], placement: false, usable: () => true, exists: () => true, next: () => 'x', waiting: false, now: 1, prep: 'e' as string | undefined, ...more,
  });
  const kinds = ({ steps }: { steps: readonly { kind: string }[] }) => steps.map(({ kind }) => kind);

  it('放在最后，给它留一个位置，自动排的让位', () => {
    expect(kinds(planRoute(input({ prep: undefined })))).toEqual(['review', 'mend', 'learn', 'explain']);
    expect(kinds(planRoute(input()))).toEqual(['review', 'mend', 'learn', 'prep']);
  });
  it('布置的任务排满了、或者有摸底，今天就不预习', () => {
    expect(kinds(planRoute(input({ tasks: tasks('a', 'b', 'c', 'd') })))).toEqual(['explain', 'explain', 'explain', 'explain']);
    expect(kinds(planRoute(input({ placement: true })))).toEqual(['placement']);
  });
  it('路线存下以后才布置预习：没动过的自动那步让位；都是布置的就不挤', () => {
    const empty = { events: [], explanations: [], mistakes: [{ kid: 'k', node: 'b', fixedAt: null }], placements: [], preps: [] } as unknown as Family;
    const stored = planRoute(input({ prep: undefined }));
    const resumed = resumeRoute(stored, empty, 'k', input());
    expect(kinds(resumed)).toEqual(['review', 'mend', 'learn', 'prep']);
    const full = { steps: stored.steps.map((step) => ({ ...step, kind: 'explain' as const, assigned: true })), later: [] };
    const kept = resumeRoute(full, empty, 'k', input({ tasks: full.steps.flatMap(({ nodes }) => tasks(...nodes)) }));
    expect(kinds(kept)).toEqual(Array.from({ length: ROUTE_STEPS }, () => 'explain'));
  });
  it('预习完了，这一步就算做完', () => {
    const me = home();
    me.assign('c');
    const step = { kind: 'prep' as const, nodes: ['c'], at: me.now, assigned: true };
    expect(stepDone(me.family, me.kid, step, () => true)).toBe(false);
    me.finish('c');
    expect(stepDone(me.family, me.kid, step, () => true)).toBe(true);
  });
});
