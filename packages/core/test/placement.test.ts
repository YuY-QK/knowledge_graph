import { describe, expect, it } from 'vitest';
import {
  ancestors, answerPlacement, applyChange, applyPlacement, buildGraph, deletePlacement, endPlacement, extendPlacement, foldProgress, judgeAnswers, lastPlacement,
  markLearned, openPlacement, placementBook, placementRoots, placementScope, placementStars, placementState, readFamily, saveKid, startPlacement, starState,
  type ActionContext, type Change, type Graph, type LocalRecord, type NodeDoc, type PlacementAnswer, type StarState,
} from '../src/index.ts';

const node = (id: string, grade: number, requires: string[] = [], term: 1 | 2 = 1): NodeDoc => ({
  id, title: id, book: { grade, term }, requires, summary: '', example: '', keyPoints: [], quizzes: [],
});
/** a → b → c → d → e → f 一条线，g、h 从 b 分出去，x 不相干 */
const line = buildGraph(
  [node('a', 1), node('b', 1, ['a']), node('x', 1), node('c', 2, ['b']), node('d', 3, ['c']), node('g', 3, ['b']), node('e', 4, ['d']), node('f', 5, ['e']), node('h', 5, ['g'])],
  [],
);
const five = { grade: 5, term: 1 } as const;
const answer = (id: string, result: PlacementAnswer['result'], more: Partial<PlacementAnswer> = {}): PlacementAnswer => ({
  node: id, prompt: '1 + 1 = ？', given: '2', answer: '2', result, sure: true, final: false, ...more,
});
const all = () => true;

/** 按孩子会什么来答，一直做到完 */
function run(graph: Graph, can: (id: string) => boolean, { limit = 99, book = five as { grade: number; term: 1 | 2 }, canAsk = all as (one: { id: string }) => boolean } = {}) {
  const answers: PlacementAnswer[] = [];
  for (;;) {
    const state = placementState(graph, { book, answers, limit }, canAsk);
    if (state.next === null) return { ...state, answers };
    answers.push(answer(state.next, can(state.next) ? 'right' : 'wrong'));
    if (answers.length > 200) throw new Error('停不下来');
  }
}

describe('一个知识点会不会', () => {
  const right = (sure = true, final = false) => answer('a', 'right', { sure, final });
  const wrong = (final = false) => answer('a', 'wrong', { final });
  it('自己填的对一道就算会，选的可能是猜的，要对两道', () => {
    expect(judgeAnswers([right()])).toBe('known');
    expect(judgeAnswers([right(false)])).toBeNull();
    expect(judgeAnswers([right(false), right(false)])).toBe('known');
  });
  it('错一道再给一次机会，错两道才算不会', () => {
    expect(judgeAnswers([wrong()])).toBeNull();
    expect(judgeAnswers([wrong(), right()])).toBe('known');
    expect(judgeAnswers([wrong(), wrong()])).toBe('weak');
    expect(judgeAnswers([right(false), wrong(), wrong()])).toBe('weak');
  });
  it('说不会就不再考；没有别的题时以最后一道为准', () => {
    expect(judgeAnswers([answer('a', 'skip')])).toBe('weak');
    expect(judgeAnswers([wrong(true)])).toBe('weak');
    expect(judgeAnswers([right(false, true)])).toBe('known');
  });
});

describe('考哪些、往回找', () => {
  it('只管这一册和它的前置，不相干的不考', () => {
    expect(placementScope(line, five).map(({ id }) => id).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  });
  it('全都会：每条线考靠后的一两个就够了', () => {
    const { known, weak, answers } = run(line, all);
    expect([known.size, weak.size, answers.length]).toEqual([8, 0, 3]);
  });
  it('答不上来就往前找，找到会的为止', () => {
    // 会 a、b、g、h，从 c 开始不会
    const { known, weak, later, open, answers } = run(line, (id) => ['a', 'b', 'g', 'h'].includes(id));
    expect([...known].sort()).toEqual(['a', 'b', 'g', 'h']);
    expect(weak.has('c')).toBe(true);
    expect(placementRoots(line, weak)).toEqual(['c']);
    expect([...weak, ...later].sort()).toEqual(['c', 'd', 'e', 'f']);
    expect(open.size).toBe(0);
    expect(answers.length).toBeLessThanOrEqual(8);
  });
  it('错了一道，接着考同一个知识点', () => {
    const first = placementState(line, { book: five, answers: [], limit: 20 }, all).next!;
    const again = placementState(line, { book: five, answers: [answer(first, 'wrong')], limit: 20 }, all);
    expect(again.next).toBe(first);
    expect([again.weak.size, again.known.size]).toEqual([0, 0]);
  });
  it('没有题的不考，会了后面的就算会；到了上限就停', () => {
    const state = run(line, all, { canAsk: ({ id }) => !['f', 'h', 'e'].includes(id) });
    expect(state.answers.map((one) => one.node).sort()).toEqual(['d', 'g']);
    expect([...state.open].sort()).toEqual(['e', 'f', 'h']);
    expect(state.left).toBe(0);
    const short = run(line, () => false, { limit: 2 });
    expect(short.answers).toHaveLength(2);
    expect(short.left).toBeGreaterThan(0);
  });
  it('考过以后知识点没了，答过的那几道不算', () => {
    const state = placementState(line, { book: five, answers: [answer('gone', 'wrong')], limit: 20 }, all);
    expect(state.weak.size).toBe(0);
    expect(state.next).not.toBeNull();
  });
  it('随便什么样的图、什么样的孩子：都停得下来，不粗心就全判对', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 60; round++) {
      const docs = Array.from({ length: 40 }, (_, i) =>
        node(`n${i}`, Math.min(5, Math.floor(i / 8) + 1), [...new Set(Array.from({ length: Math.floor(random() * 3) }, () => `n${Math.floor(random() * i)}`))].filter((id) => i > 0 && id !== `n${i}`)));
      const graph = buildGraph(docs, []);
      const gaps = new Set(docs.filter(() => random() < 0.08).map(({ id }) => id));
      const can = (id: string) => !gaps.has(id) && ![...ancestors(graph, id)].some((one) => gaps.has(one));
      const { scope, known, weak, later, open } = run(graph, can);
      expect(open.size).toBe(0);
      expect(scope.filter((id) => can(id) !== known.has(id))).toEqual([]);
      expect(known.size + weak.size + later.size).toBe(scope.length);
      // 补起的地方，前面的都会
      for (const id of placementRoots(graph, weak)) expect([...ancestors(graph, id)].every((one) => known.has(one))).toBe(true);
    }
  });
});

describe('默认从哪一册考起', () => {
  const progress = (ids: string[]) => new Map(ids.map((id) => [id, { learned: true, level: 0, last: 0, lastDay: '' }]));
  it('本年级开始学了就考那一册，没有就考前一年级的', () => {
    expect(placementBook(line, 5, progress(['a', 'f']))).toEqual(five);
    expect(placementBook(line, 5, progress(['a']))).toEqual({ grade: 4, term: 1 });
    expect(placementBook(line, 1, progress([]))).toEqual({ grade: 1, term: 1 });
    expect(placementBook(buildGraph([], []), 1, progress([]))).toBeNull();
  });
});

/** 一台设备和一个五年级的孩子 */
function device() {
  const records = new Map<string, LocalRecord>();
  let n = 0;
  let now = 1000;
  const ctx = (): ActionContext => ({ now, day: '2026-12-23', newId: () => `id${n++}` });
  const write = (changes: Change[]) => {
    for (const change of changes) records.set(`${change.type}/${change.id}`, applyChange(records.get(`${change.type}/${change.id}`), change, { at: now, device: 'd' }));
  };
  const family = () => readFamily(records.values());
  const { id, changes } = saveKid(ctx(), family(), { name: '小宝', grade: 5 });
  write(changes);
  const kid = { id, grade: 5 };
  const progress = () => foldProgress(family().events.filter((event) => event.kid === id));
  const star = (one: string) => starState(progress().get(one), 'std', now);
  const say = (result: (id: string) => PlacementAnswer['result']) => {
    for (let open = openPlacement(family(), id); open; open = openPlacement(family(), id)) {
      const next = placementState(line, open, all).next!;
      write(answerPlacement(ctx(), family(), line, all, { id: open.id, answer: answer(next, result(next)) }));
    }
    return lastPlacement(family(), id)!;
  };
  const stars = (except = new Set<string>()) => {
    const last = lastPlacement(family(), id)!;
    return placementStars(line, kid, last, placementState(line, last, all), star, progress(), except);
  };
  return { ctx, write, family, kid, say, star, stars, progress, tick: (ms = 1000) => (now += ms) };
}

describe('布置、做、看结果', () => {
  it('没做完的只有一个；答一道存一道，考完了自己结束', () => {
    const d = device();
    d.write(startPlacement(d.ctx(), d.family(), { kid: d.kid, book: five, subject: 'math' }));
    expect(startPlacement(d.ctx(), d.family(), { kid: d.kid, book: five, subject: 'math' })).toEqual([]);
    const open = openPlacement(d.family(), d.kid.id)!;
    expect(open).toMatchObject({ book: five, answers: [], doneAt: null, appliedAt: null, limit: 20 });
    const last = d.say(() => 'right');
    expect(last.answers).toEqual(['e', 'h', 'f'].map((id) => answer(id, 'right')));
    expect(last.doneAt).toBe(1000);
    expect(answerPlacement(d.ctx(), d.family(), line, all, { id: open.id, answer: answer('a', 'right') })).toEqual([]);
  });
  it('会的点亮，学得越早亮得越久；没学牢的变成待点亮；更新只能做一次', () => {
    const d = device();
    // 家长原先以为前面的都会
    d.write(markLearned(d.ctx(), d.kid, ['a', 'b', 'c', 'd'].map((id) => ({ node: id, learned: true, nodeGrade: 1 }))));
    d.tick();
    d.write(startPlacement(d.ctx(), d.family(), { kid: d.kid, book: five, subject: 'math' }));
    const last = d.say((id) => (['a', 'b', 'g', 'h'].includes(id) ? 'right' : 'wrong'));
    expect(d.stars()).toContainEqual({ node: 'h', learned: true, level: 3 });
    expect(d.stars()).toContainEqual({ node: 'g', learned: true, level: 5 });
    expect(d.stars()).toContainEqual({ node: 'c', learned: true, level: 0 });
    // 本来就亮着的会的不动
    expect(d.stars().some((one) => one.node === 'a')).toBe(false);
    // 家长说只是粗心
    expect(d.stars(new Set(['c'])).some((one) => one.node === 'c')).toBe(false);
    d.write(applyPlacement(d.ctx(), d.family(), last.id, d.stars()));
    expect([d.star('h').state, d.star('g').state, d.star('c').state, d.star('a').state]).toEqual(['lit', 'lit', 'ready', 'lit']);
    expect(lastPlacement(d.family(), d.kid.id)!.appliedAt).not.toBeNull();
    expect(applyPlacement(d.ctx(), d.family(), last.id, [])).toEqual([]);
    expect(d.stars()).toEqual([]);
  });
  it('排着队等复习的，摸底考过了就重新开始算天数', () => {
    const d = device();
    d.write(startPlacement(d.ctx(), d.family(), { kid: d.kid, book: five, subject: 'math' }));
    const last = d.say(() => 'right');
    const queued = (): StarState => ({ state: 'lit', glow: 0, daysLeft: 0, queued: true });
    const lit = (): StarState => ({ state: 'lit', glow: 0.5, daysLeft: 9 });
    const changed = (star: () => StarState) => placementStars(line, d.kid, last, placementState(line, last, all), star, new Map());
    expect(changed(queued).length).toBeGreaterThan(0);
    expect(changed(lit)).toEqual([]);
  });
  it('本来没学、又说不会的，还是没学；答错的算学过', () => {
    const d = device();
    d.write(startPlacement(d.ctx(), d.family(), { kid: d.kid, book: five, subject: 'math' }));
    const last = d.say(() => 'skip');
    expect(last.answers.length).toBeGreaterThan(0);
    expect(d.stars()).toEqual([]);
    d.write(deletePlacement(d.family(), last.id));
    d.write(startPlacement(d.ctx(), d.family(), { kid: d.kid, book: five, subject: 'math' }));
    d.say(() => 'wrong');
    expect(d.stars().every((one) => one.level === 0)).toBe(true);
    expect(d.stars().length).toBeGreaterThan(0);
  });
  it('摸底以后孩子又自己做题点亮的，不会被旧结果改回去', () => {
    const d = device();
    d.write(startPlacement(d.ctx(), d.family(), { kid: d.kid, book: five, subject: 'math' }));
    d.say(() => 'wrong');
    const weak = d.stars()[0]!.node;
    d.tick();
    d.write([{ type: 'event', id: 'later', kid: d.kid.id, fields: { node: weak, at: 2000, day: '2026-12-23', effect: 'pass' } }]);
    expect(d.stars().some((one) => one.node === weak)).toBe(false);
  });
  it('可以提前结束，再接着考一轮；更新过就不能再接', () => {
    const d = device();
    d.write(startPlacement(d.ctx(), d.family(), { kid: d.kid, book: five, subject: 'math' }));
    const { id } = openPlacement(d.family(), d.kid.id)!;
    d.write(answerPlacement(d.ctx(), d.family(), line, all, { id, answer: answer('h', 'wrong') }));
    d.write(endPlacement(d.ctx(), d.family(), id));
    expect(openPlacement(d.family(), d.kid.id)).toBeUndefined();
    d.write(extendPlacement(d.family(), d.kid, id));
    expect(openPlacement(d.family(), d.kid.id)).toMatchObject({ limit: 21, answers: [answer('h', 'wrong')] });
    d.write(endPlacement(d.ctx(), d.family(), id));
    d.write(applyPlacement(d.ctx(), d.family(), id, []));
    expect(extendPlacement(d.family(), d.kid, id)).toEqual([]);
  });
  it('格式不对的记录不会让整个应用打不开', () => {
    const d = device();
    d.write([{ type: 'placement', id: 'bad', kid: d.kid.id, fields: { grade: 5, term: 1, at: 1, limit: 20, answers: [{ node: 'a' }], doneAt: null, appliedAt: null } }]);
    expect(d.family().placements).toEqual([]);
    expect(d.family().unreadable).toBe(1);
  });
});
