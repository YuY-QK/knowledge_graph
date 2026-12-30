import { describe, expect, it } from 'vitest';
import {
  applyChange, assignTask, cancelTask, currentTasks, finishQuiz, foldProgress, markLearned, noteWrong, readFamily, saveKid,
  type ActionContext, type Change, type LocalRecord,
} from '../src/index.ts';

/** 一台设备：改动写进记录，再读出来 */
function device() {
  const records = new Map<string, LocalRecord>();
  let n = 0;
  const ctx = (now = 1000, day = '2026-12-22'): ActionContext => ({ now, day, newId: () => `id${n++}` });
  const write = (changes: Change[], at = 1) => {
    for (const change of changes) {
      const key = `${change.type}/${change.id}`;
      records.set(key, applyChange(records.get(key), change, { at, device: 'd' }));
    }
  };
  const family = () => readFamily(records.values());
  const { id: kid, changes } = saveKid(ctx(), family(), { name: ' 小明 ', grade: 1 });
  write(changes);
  return { records, ctx, write, family, kid };
}
const pick = (kid: string) => ({ kid, node: 'add9' });

describe('改动', () => {
  it('只改传进来的字段，时间也只记在这些字段上', () => {
    const one = applyChange(undefined, { type: 'kid', id: 'k', kid: null, fields: { name: 'a', grade: 1 } }, { at: 1, device: 'x' });
    const two = applyChange(one, { type: 'kid', id: 'k', kid: null, fields: { grade: 2 } }, { at: 2, device: 'y' });
    expect(two.fields).toEqual({ name: 'a', grade: 2 });
    expect([two.stamps['name']!.at, two.stamps['grade']!.at]).toEqual([1, 2]);
  });
  it('删除后内容清空，也不会被晚到的改动救活', () => {
    const one = applyChange(undefined, { type: 'task', id: 't', kid: 'k', fields: { node: 'n' } }, { at: 1, device: 'x' });
    const gone = applyChange(one, { type: 'task', id: 't', kid: 'k', deleted: true }, { at: 2, device: 'x' });
    expect(gone).toMatchObject({ fields: {}, deleted: true });
    expect(applyChange(gone, { type: 'task', id: 't', kid: 'k', fields: { node: 'n' } }, { at: 3, device: 'x' })).toBe(gone);
  });
});

describe('错题里存的题目样子', () => {
  it('跟着错题存下来再读出来；读不懂的当没有，错题还在；没有的不多出一项', () => {
    const d = device();
    const asked = { prompt: '{1/2} 和 {1/3}', options: [{ value: '{1/2}' }, { value: '图', figure: 'f' }], figure: 'g', visual: { type: 'pie', parts: 2 } };
    d.write(noteWrong(d.ctx(), d.family(), { ...pick(d.kid), wrong: [{ text: '甲', asked }, { text: '乙' }] }));
    expect(d.family().mistakes.map((one) => one.asked)).toEqual([asked, undefined]);
    expect('asked' in d.family().mistakes[1]!).toBe(false);
    d.write([{ type: 'mistake', id: d.family().mistakes[0]!.id, kid: d.kid, fields: { asked: { options: 3 } } }], 2);
    expect(d.family().mistakes.map(({ text, asked }) => [text, asked])).toEqual([['甲', undefined], ['乙', undefined]]);
    expect(d.family().unreadable).toEqual(0);
  });
});

describe('孩子', () => {
  it('昵称去掉空格；改年级不动昵称和顺序；最多 6 个', () => {
    const d = device();
    expect(d.family().kids).toEqual([{ id: d.kid, name: '小明', grade: 1, order: 0 }]);
    d.write(saveKid(d.ctx(), d.family(), { id: d.kid, name: '小明', grade: 2 }).changes);
    expect(d.family().kids[0]).toMatchObject({ grade: 2, order: 0 });
    for (let i = 0; i < 5; i++) d.write(saveKid(d.ctx(), d.family(), { name: `娃${i}`, grade: 1 }).changes);
    expect(d.family().kids.map((k) => k.order)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(() => saveKid(d.ctx(), d.family(), { name: '多了', grade: 1 })).toThrow('最多');
    expect(() => saveKid(d.ctx(), d.family(), { name: '  ', grade: 1 })).toThrow('昵称');
  });
  it('孩子删掉以后，他的记录都不算', () => {
    const d = device();
    d.write(assignTask(d.ctx(), d.family(), { ...pick(d.kid), kind: 'quiz' }));
    d.write([{ type: 'kid', id: d.kid, kid: null, deleted: true }]);
    expect(d.family()).toMatchObject({ kids: [], tasks: [], unreadable: 0 });
  });
  it('读不出来的记录要数出来', () => {
    const d = device();
    d.write([{ type: 'task', id: 'bad', kid: d.kid, fields: { node: 3 } }]);
    expect(d.family().unreadable).toBe(1);
  });
});

describe('任务', () => {
  it('没做完不能重复布置；两台设备布置了同样的，只显示一个，一起完成、一起撤回', () => {
    const d = device();
    const task = { ...pick(d.kid), kind: 'quiz' } as const;
    const empty = d.family();
    d.write(assignTask(d.ctx(), empty, task));
    expect(assignTask(d.ctx(), d.family(), task)).toEqual([]);
    d.write(assignTask(d.ctx(), empty, task));
    expect(d.family().tasks).toHaveLength(2);
    expect(currentTasks(d.family(), d.kid, () => true)).toHaveLength(1);
    expect(cancelTask(d.family(), task)).toHaveLength(2);
    d.write(finishQuiz(d.ctx(2000), d.family(), { ...pick(d.kid), total: 3, right: 3, wrong: [] }).changes);
    expect(d.family().tasks.every((t) => t.doneAt === 2000)).toBe(true);
    expect(currentTasks(d.family(), d.kid, () => true)).toHaveLength(1);
    expect(currentTasks(d.family(), d.kid, () => false)).toHaveLength(0);
  });
});

describe('做题', () => {
  it('没全对：记错题，任务算完成，不点亮；再全对一次就订正并点亮', () => {
    const d = device();
    d.write(markLearned(d.ctx(1), { id: d.kid, grade: 1 }, [{ node: 'add9', nodeGrade: 1, learned: true }]));
    d.write(assignTask(d.ctx(), d.family(), { ...pick(d.kid), kind: 'quiz' }));
    const bad = finishQuiz(d.ctx(2000), d.family(), { ...pick(d.kid), total: 3, right: 2, wrong: [{ text: '9 + 5 选了 13', root: 'split10' }] });
    expect(bad).toMatchObject({ passed: false, allRight: false });
    d.write(bad.changes);
    expect(d.family().mistakes).toMatchObject([{ source: 'quiz', root: 'split10', fixedAt: null }]);
    expect(d.family().tasks[0]!.doneAt).toBe(2000);
    expect(foldProgress(d.family().events).get('add9')).toMatchObject({ learned: true, level: 0 });

    const good = finishQuiz(d.ctx(3000), d.family(), { ...pick(d.kid), total: 3, right: 3, wrong: [] });
    expect(good).toMatchObject({ passed: true, allRight: true });
    d.write(good.changes);
    expect(d.family().mistakes[0]!.fixedAt).toBe(3000);
    expect(foldProgress(d.family().events).get('add9')).toMatchObject({ level: 1 });
  });
  it('做错的当场补对一道，也点亮；错题照记并算订正，旧错题不动', () => {
    const d = device();
    d.write(noteWrong(d.ctx(), d.family(), { ...pick(d.kid), wrong: [{ text: '旧' }] }));
    const result = finishQuiz(d.ctx(2000), d.family(), { ...pick(d.kid), total: 3, right: 3, wrong: [{ text: '新', fixed: true }] });
    expect(result).toMatchObject({ passed: true, allRight: false });
    d.write(result.changes);
    expect(d.family().mistakes.map((m) => [m.text, m.fixedAt])).toEqual([['旧', null], ['新', 2000]]);
    expect(foldProgress(d.family().events).get('add9')).toMatchObject({ learned: true, level: 1 });
  });
  it('没学的也能做：通过直接点亮，没通过就算学过', () => {
    const lit = device();
    lit.write(finishQuiz(lit.ctx(), lit.family(), { ...pick(lit.kid), total: 3, right: 3, wrong: [] }).changes);
    expect(foldProgress(lit.family().events).get('add9')).toMatchObject({ learned: true, level: 1 });
    const ready = device();
    ready.write(finishQuiz(ready.ctx(), ready.family(), { ...pick(ready.kid), total: 3, right: 2, wrong: [{ text: 'x' }] }).changes);
    expect(foldProgress(ready.family().events).get('add9')).toMatchObject({ learned: true, level: 0 });
  });
  it('点亮过的没通过，等级不变', () => {
    const d = device();
    d.write(finishQuiz(d.ctx(), d.family(), { ...pick(d.kid), total: 3, right: 3, wrong: [] }).changes);
    d.write(finishQuiz(d.ctx(2000), d.family(), { ...pick(d.kid), total: 3, right: 1, wrong: [{ text: 'x' }, { text: 'y' }] }).changes);
    expect(foldProgress(d.family().events).get('add9')).toMatchObject({ learned: true, level: 1 });
  });
  it('中途退出只记做错的题，不算完成', () => {
    const d = device();
    d.write(assignTask(d.ctx(), d.family(), { ...pick(d.kid), kind: 'quiz' }));
    d.write(noteWrong(d.ctx(), d.family(), { ...pick(d.kid), wrong: [{ text: 'x' }] }));
    expect(d.family().mistakes).toHaveLength(1);
    expect(d.family().events).toHaveLength(0);
    expect(d.family().tasks[0]!.doneAt).toBeNull();
  });
  it('答错当场存过的，做完时不重复记；补对、标错因改的是同一条', () => {
    const d = device();
    const save = (wrong: { id: string; text: string; cause?: 'slip'; fixed?: boolean }, now: number) => d.write(noteWrong(d.ctx(now), d.family(), { ...pick(d.kid), wrong: [wrong] }), now);
    save({ id: 'm', text: 'x' }, 1000);
    expect(noteWrong(d.ctx(1500), d.family(), { ...pick(d.kid), wrong: [{ id: 'm', text: 'x' }] })).toEqual([]);
    save({ id: 'm', text: 'x', cause: 'slip' }, 2000);
    d.write(finishQuiz(d.ctx(3000), d.family(), { ...pick(d.kid), total: 1, right: 1, wrong: [{ id: 'm', text: 'x', cause: 'slip', fixed: true }] }).changes, 3000);
    expect(d.family().mistakes).toMatchObject([{ id: 'm', at: 1000, cause: 'slip', fixedAt: 3000 }]);
    save({ id: 'm', text: 'x', fixed: true }, 4000);
    expect(d.family().mistakes).toMatchObject([{ cause: null, fixedAt: 3000 }]);
  });
  it('最多错 1 道的规则下点亮，但不订正旧错题', () => {
    const d = device();
    d.write([{ type: 'rule', id: 'pass', kid: null, fields: { value: 'one' } }]);
    d.write(noteWrong(d.ctx(), d.family(), { ...pick(d.kid), wrong: [{ text: '旧' }] }));
    const result = finishQuiz(d.ctx(), d.family(), { ...pick(d.kid), total: 3, right: 2, wrong: [{ text: '新' }] });
    expect(result).toMatchObject({ passed: true, allRight: false });
    d.write(result.changes);
    expect(d.family().mistakes.filter((m) => m.fixedAt === null)).toHaveLength(2);
  });
});
