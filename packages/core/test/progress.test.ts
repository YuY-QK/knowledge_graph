import { describe, expect, it } from 'vitest';
import { foldProgress, quizPassed, recentStudy, startLevel, starState, type LearningEvent } from '../src/index.ts';

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const event = (id: string, day: number, hour: number, effect: LearningEvent['effect'], minute = 0): LearningEvent => ({
  id, kid: 'k', node: 'n', at: at(day, hour, minute), day: `2026-12-${day}`, effect,
});
const pass = { type: 'pass' } as const;
const level = (events: LearningEvent[]) => foldProgress(events).get('n')?.level;

describe('进度', () => {
  it('每通过一次升一级，最高 6 级', () => {
    expect(level([event('a', 1, 9, pass)])).toBe(1);
    expect(level([1, 2, 3, 4, 5, 6, 7, 8].map((d) => event(`e${d}`, d, 9, pass)))).toBe(6);
  });
  it('同一天只升一级，但会更新时间；跨零点算新的一天', () => {
    const same = foldProgress([event('a', 1, 9, pass), event('b', 1, 20, pass)]).get('n');
    expect(same).toMatchObject({ level: 1, last: at(1, 20) });
    expect(level([event('a', 1, 23, pass, 59), event('b', 2, 0, pass, 1)])).toBe(2);
  });
  it('标记学过当天就能点亮；直接点亮的当天再通过不升级', () => {
    expect(level([event('a', 1, 9, { type: 'set', learned: true, level: 0 }), event('b', 1, 10, pass)])).toBe(1);
    expect(level([event('a', 1, 9, { type: 'set', learned: true, level: 3 }), event('b', 1, 10, pass)])).toBe(3);
  });
  it('没通过只降一级，一天最多一次，最低 1 级，天数接着算；当天又通过就补回来', () => {
    const none = { type: 'none' } as const;
    const three = [1, 2, 3].map((d) => event(`e${d}`, d, 9, pass));
    expect(foldProgress([...three, event('x', 9, 9, none), event('y', 9, 10, none)]).get('n')).toMatchObject({ level: 2, last: at(3, 9) });
    expect(level([...three, event('x', 9, 9, none), event('y', 9, 10, pass)])).toBe(3);
    expect(level([event('a', 1, 9, pass), event('b', 2, 9, none)])).toBe(1);
    // 待点亮的还是待点亮，没学过的不会多出来
    expect(level([event('a', 1, 9, { type: 'set', learned: true, level: 0 }), event('b', 2, 9, none)])).toBe(0);
    expect(level([event('a', 1, 9, none)])).toBeUndefined();
  });
  it('家长标记点亮的记着还没自己做过，做一次就不算了', () => {
    const marked = event('a', 1, 9, { type: 'set', learned: true, level: 5 });
    expect(foldProgress([marked]).get('n')!.marked).toBe(true);
    for (const effect of [pass, { type: 'none' } as const]) expect(foldProgress([marked, event('b', 2, 9, effect)]).get('n')!.marked).toBeUndefined();
    expect(foldProgress([event('a', 1, 9, { type: 'set', learned: true, level: 0 })]).get('n')!.marked).toBeUndefined();
  });
  it('做对后面的，用得上的重新开始算天数，不升级；没点亮的、没通过的不算', () => {
    const on = (id: string, node: string, day: number, effect: LearningEvent['effect']): LearningEvent => ({ ...event(id, day, 9, effect), node });
    const uses = (node: string) => (node === 'n' ? ['lit', 'ready', 'new'] : []);
    const before = [on('a', 'lit', 1, pass), on('b', 'ready', 1, { type: 'set', learned: true, level: 0 })];
    const after = foldProgress([...before, on('c', 'n', 5, pass)], uses);
    expect(after.get('lit')).toMatchObject({ level: 1, last: at(5, 9), lastDay: '2026-12-1' });
    expect(after.get('ready')).toMatchObject({ level: 0, last: at(1, 9) });
    expect(after.has('new')).toBe(false);
    expect(foldProgress([...before, on('c', 'n', 5, { type: 'none' })], uses).get('lit')!.last).toBe(at(1, 9));
    // 当天刚做错的不算，隔天再用到才算
    const missed = [...before, on('bb', 'lit', 5, { type: 'none' }), on('c', 'n', 5, pass)];
    expect(foldProgress(missed, uses).get('lit')!.last).toBe(at(1, 9));
    expect(foldProgress([...missed, on('e', 'n', 6, pass)], uses).get('lit')!.last).toBe(at(6, 9));
  });
  it('标记没学会清零', () => {
    expect(foldProgress([event('a', 1, 9, pass), event('b', 2, 9, { type: 'set', learned: false, level: 4 })]).get('n')).toMatchObject({ learned: false, level: 0 });
  });
  it('和到达顺序、重复到达无关', () => {
    const events = [event('a', 1, 9, pass), event('b', 1, 9, { type: 'set', learned: true, level: 2 }), event('c', 2, 9, pass), event('d', 3, 9, pass)];
    const expected = foldProgress(events);
    expect(foldProgress([...events].reverse())).toEqual(expected);
    expect(foldProgress([events[2]!, events[0]!, events[3]!, events[1]!, events[2]!])).toEqual(expected);
  });
});

describe('状态和规则', () => {
  const p = { learned: true, level: 1, last: at(1, 9), lastDay: '2026-12-1' };
  it('正好到时间还亮着，过了才该复习；时钟往回拨不出错', () => {
    expect(starState(p, 'std', at(3, 9)).state).toBe('lit');
    expect(starState(p, 'std', at(3, 9, 1))).toEqual({ state: 'dim', daysOver: 1 });
    expect(starState(p, 'std', at(1, 1))).toMatchObject({ state: 'lit', glow: 1 });
  });
  it('点亮要求', () => {
    expect(quizPassed(3, 3, 'all')).toBe(true);
    expect(quizPassed(2, 3, 'all')).toBe(false);
    expect(quizPassed(2, 3, 'one')).toBe(true);
    expect(quizPassed(1, 2, 'one')).toBe(false);
    expect(quizPassed(0, 0, 'all')).toBe(false);
  });
  it('起始等级', () => {
    expect([startLevel(5, 2), startLevel(5, 3), startLevel(1, 1)]).toEqual([5, 0, 0]);
  });
});

describe('最近几天学了什么', () => {
  const days = ['2026-12-1', '2026-12-2', '2026-12-3'];
  const on = (id: string, node: string, day: number, effect: LearningEvent['effect']): LearningEvent => ({ ...event(id, day, 9, effect), node });
  it('做题和讲解都算一次；点亮的最近的在前，不重复', () => {
    const events = [on('a', 'x', 1, pass), on('b', 'y', 3, pass), on('c', 'x', 3, { type: 'none' }), on('d', 'z', 2, pass), on('e', 'x', 2, pass)];
    const study = recentStudy(events, days);
    expect(study.times).toEqual([1, 2, 2]);
    expect(study.lit[0]).toBe('y');
    expect([...study.lit].sort()).toEqual(['x', 'y', 'z']);
  });
  it('家长标记的、更早的不算', () => {
    expect(recentStudy([on('a', 'x', 3, { type: 'set', learned: true, level: 5 }), on('b', 'x', 9, pass)], days)).toEqual({ times: [0, 0, 0], lit: [] });
  });
});
