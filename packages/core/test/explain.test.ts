import { describe, expect, it } from 'vitest';
import {
  applyChange, assignTask, deleteExplanation, deleteMistake, finishQuiz, fixMistake, foldProgress, hasOpenTask, lastReview, pointsToFix, readFamily,
  recentReviews, recordMistake, reviewExplanation, saveKid, submitExplanation, tellings, waitingExplanations,
  type ActionContext, type Change, type LocalRecord, type PointCheck,
} from '../src/index.ts';

const DAY = 86_400_000;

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
  const { id: kid, changes } = saveKid(ctx(), family(), { name: '小明', grade: 1 });
  write(changes);
  const level = (node: string) => foldProgress(family().events).get(node);
  /** 交一次，返回编号 */
  const submit = (node = 'add9', now = 1000, text = '') => {
    write(submitExplanation(ctx(now), family(), { kid, node, way: text ? 'text' : 'talk', text }));
    return family().explanations.at(-1)!.id;
  };
  const review = (id: string, result: 'pass' | 'again', now = 2000, checks: PointCheck[] = [], fluent = false) =>
    write(reviewExplanation(ctx(now), family(), id, { result, fluent, checks }));
  return { records, ctx, write, family, kid, level, submit, review };
}

describe('讲一讲：交给家长', () => {
  it('当面讲不用写字；写下来的不能是空的，前后空格去掉', () => {
    const d = device();
    d.submit();
    expect(d.family().explanations).toMatchObject([{ way: 'talk', text: '', review: null }]);
    const typed = (text: string) => submitExplanation(d.ctx(), d.family(), { kid: d.kid, node: 'add9', way: 'text', text });
    expect(() => typed('  \n')).toThrow('先写几句，再交给家长');
    d.write(typed(' 先凑十\n再加 '));
    expect(d.family().explanations.at(-1)!.text).toBe('先凑十\n再加');
  });
  it('交了以后，讲一讲的任务算完成，做题的任务不动', () => {
    const d = device();
    for (const kind of ['quiz', 'explain'] as const) d.write(assignTask(d.ctx(), d.family(), { kid: d.kid, node: 'add9', kind }));
    d.submit();
    expect(hasOpenTask(d.family(), d.kid, 'add9', 'explain')).toBe(false);
    expect(hasOpenTask(d.family(), d.kid, 'add9', 'quiz')).toBe(true);
    expect(waitingExplanations(d.family(), d.kid)).toHaveLength(1);
    expect(waitingExplanations(d.family(), 'other')).toHaveLength(0);
  });
});

describe('讲一讲：家长评价', () => {
  it('讲明白了就点亮，没学的也一样；要点原文和勾选一起存', () => {
    const d = device();
    const id = d.submit();
    d.review(id, 'pass', 2000, [{ text: '先凑十', ok: true }, { text: '再加剩下的', ok: false }]);
    expect(d.level('add9')).toMatchObject({ learned: true, level: 1 });
    expect(d.family().explanations[0]!.review).toEqual({
      result: 'pass', at: 2000, checks: [{ text: '先凑十', ok: true }, { text: '再加剩下的', ok: false }],
    });
    expect(waitingExplanations(d.family(), d.kid)).toHaveLength(0);
    expect(d.family().tasks).toHaveLength(0);
  });
  it('再练练：重新布置一次，不点亮；没学的记成学过，亮着的不变', () => {
    const d = device();
    d.review(d.submit(), 'again');
    expect(d.level('add9')).toMatchObject({ learned: true, level: 0 });
    expect(hasOpenTask(d.family(), d.kid, 'add9', 'explain')).toBe(true);
    d.write(finishQuiz(d.ctx(3000), d.family(), { kid: d.kid, node: 'add8', total: 3, right: 3, wrong: [] }).changes);
    d.review(d.submit('add8', 4000), 'again', 5000);
    expect(d.level('add8')).toMatchObject({ learned: true, level: 1 });
  });
  it('已经布置过的，再练练不重复布置', () => {
    const d = device();
    const id = d.submit();
    d.write(assignTask(d.ctx(), d.family(), { kid: d.kid, node: 'add9', kind: 'explain' }));
    d.review(id, 'again');
    expect(d.family().tasks).toHaveLength(1);
  });
  it('两位家长各自点了通过，合起来只算一次；评价过的再点不起作用', () => {
    const d = device();
    const id = d.submit();
    const before = d.family();
    const one = reviewExplanation(d.ctx(2000, '2026-12-22'), before, id, { result: 'pass', checks: [] });
    const two = reviewExplanation(d.ctx(2000 + DAY, '2026-12-23'), before, id, { result: 'pass', checks: [] });
    d.write(one, 1);
    d.write(two, 2);
    expect(d.family().events).toHaveLength(1);
    expect(d.level('add9')).toMatchObject({ level: 1 });
    expect(reviewExplanation(d.ctx(), d.family(), id, { result: 'again', checks: [] })).toEqual([]);
  });
  it('同一天做题点亮过，再讲明白不多升一级；隔一天会升', () => {
    const d = device();
    d.write(finishQuiz(d.ctx(1000), d.family(), { kid: d.kid, node: 'add9', total: 3, right: 3, wrong: [] }).changes);
    d.review(d.submit(), 'pass', 2000);
    expect(d.level('add9')).toMatchObject({ level: 1, last: 2000 });
    const id = d.submit('add9', DAY);
    d.write(reviewExplanation(d.ctx(DAY, '2026-12-23'), d.family(), id, { result: 'pass', checks: [] }));
    expect(d.level('add9')).toMatchObject({ level: 2 });
  });
  it('点错了可以删掉；删掉后不能再评价', () => {
    const d = device();
    const id = d.submit();
    d.write(deleteExplanation(d.family(), id));
    expect(d.family().explanations).toHaveLength(0);
    expect(reviewExplanation(d.ctx(), d.family(), id, { result: 'pass', checks: [] })).toEqual([]);
    expect(deleteExplanation(d.family(), id)).toEqual([]);
  });
});

describe('讲得怎么样', () => {
  const right = { text: '先凑十', ok: true };
  const wrong = { text: '再加剩下的', ok: false, wrong: true as const };
  const missed = { text: '举例子', ok: false };

  it('再练练是薄弱，讲明白了是基本会，很熟是熟练；按最近一次算，数一数讲过几次', () => {
    const d = device();
    d.review(d.submit('a', 1), 'again', 10);
    d.review(d.submit('b', 2), 'pass', 20);
    d.review(d.submit('c', 3), 'again', 30);
    d.review(d.submit('c', 4), 'pass', 40, [], true);
    d.submit('b', 50);
    expect(tellings(d.family(), d.kid).map(({ node, level, times }) => [node, level, times])).toEqual([['c', 'fluent', 2], ['b', 'basic', 1], ['a', 'weak', 1]]);
    expect(tellings(d.family(), 'other')).toEqual([]);
    expect(d.level('c')).toMatchObject({ level: 1 });
  });
  it('再练练不会算成熟练；以前存的评价没有这一项，照样读得出来', () => {
    const d = device();
    d.review(d.submit('a'), 'again', 10, [], true);
    const old = d.submit('b');
    d.write([{ type: 'explanation', id: old, kid: d.kid, fields: { result: 'pass', checks: [{ text: '一', ok: false }], reviewedAt: 5 } }]);
    expect(tellings(d.family(), d.kid).map(({ level }) => level)).toEqual(['weak', 'basic']);
  });
  it('两位家长评价得不一样，熟不熟也以后点的为准', () => {
    const d = device();
    const id = d.submit('a');
    const before = d.family();
    d.write(reviewExplanation(d.ctx(10), before, id, { result: 'pass', fluent: true, checks: [] }), 1);
    d.write(reviewExplanation(d.ctx(20), before, id, { result: 'pass', checks: [] }), 2);
    expect(tellings(d.family(), d.kid)[0]!.level).toBe('basic');
  });
  it('要补的要点：讲错的都算，没讲到的只在再练练时算，一条都没标就不算', () => {
    const d = device();
    const fix = (result: 'pass' | 'again', checks: PointCheck[]) => {
      d.review(d.submit('a'), result, 10, checks);
      const found = pointsToFix(d.family().explanations.at(-1)!.review!);
      d.write(deleteExplanation(d.family(), d.family().explanations.at(-1)!.id));
      return found;
    };
    expect(fix('again', [right, wrong, missed])).toEqual([wrong, missed]);
    expect(fix('pass', [right, wrong, missed])).toEqual([wrong]);
    expect(fix('again', [wrong, missed])).toEqual([wrong, missed]);
    expect(fix('again', [missed])).toEqual([]);
  });
});

describe('讲一讲：孩子看到的结果', () => {
  it('三天内的，新的在前，最多两条，同一个知识点只留最后一次', () => {
    const d = device();
    d.review(d.submit('old', 1), 'pass', 1);
    const now = 3 * DAY + 1;
    d.review(d.submit('a', now - 50), 'again', now - 40);
    d.review(d.submit('a', now - 30), 'pass', now - 20);
    d.review(d.submit('b', now - 30), 'again', now - 10);
    expect(recentReviews(d.family(), d.kid, now).map((one) => [one.node, one.review!.result])).toEqual([['b', 'again'], ['a', 'pass']]);
    d.review(d.submit('c', now - 5), 'pass', now - 1);
    expect(recentReviews(d.family(), d.kid, now).map((one) => one.node)).toEqual(['c', 'b']);
  });
  it('又讲了一遍、还没评价时，不再显示上一次的', () => {
    const d = device();
    const first = d.submit();
    d.review(first, 'again');
    d.submit('add9', 3000);
    expect(recentReviews(d.family(), d.kid, 4000)).toEqual([]);
    expect(lastReview(d.family(), d.kid, 'add9')!.id).toBe(first);
    expect(lastReview(d.family(), d.kid, 'add8')).toBeUndefined();
  });
});

describe('讲解记录读不出来', () => {
  it('格式不对的算作读不出来；孩子不在了的不算', () => {
    const d = device();
    const bad = (id: string, kid: string, fields: Record<string, string | number | null>): Change => ({ type: 'explanation', id, kid, fields });
    d.write([
      bad('x', d.kid, { node: 'add9', way: '唱歌', text: '', at: 1, result: null }),
      bad('y', d.kid, { node: 'add9', way: 'talk', text: '', at: 1, result: 'pass', checks: '没有', reviewedAt: 2 }),
      bad('z', 'gone', { node: 'add9', way: 'talk', text: '', at: 1, result: null }),
    ]);
    expect(d.family()).toMatchObject({ explanations: [], unreadable: 2 });
  });
});

describe('家长记错题', () => {
  it('记一笔、订正、删除；说明可以不写，订正过的不再改时间', () => {
    const d = device();
    d.write(recordMistake(d.ctx(1000), { kid: d.kid, node: 'add9', source: 'exam', text: ' 9 + 5 写成 13 ' }));
    d.write(recordMistake(d.ctx(500), { kid: d.kid, node: 'add9', source: 'note', text: '' }));
    const [older, newer] = d.family().mistakes;
    expect([older, newer]).toMatchObject([{ source: 'note', text: '', at: 500 }, { source: 'exam', text: '9 + 5 写成 13', fixedAt: null }]);
    d.write(fixMistake(d.ctx(2000), d.family(), newer!.id));
    expect(d.family().mistakes[1]!.fixedAt).toBe(2000);
    expect(fixMistake(d.ctx(3000), d.family(), newer!.id)).toEqual([]);
    d.write(deleteMistake(d.family(), older!.id));
    expect(d.family().mistakes).toHaveLength(1);
    expect(deleteMistake(d.family(), older!.id)).toEqual([]);
  });
});
