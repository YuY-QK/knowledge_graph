import { describe, expect, it } from 'vitest';
import {
  applyChange, assignTask, buildGraph, cancelTask, createKidView, finishQuiz, foldProgress, planRoute, readFamily, recordMistake, resumeRoute, reviewExplanation,
  routeId, saveKid, saveRoute, stepDone, stepLeft, studyReport, submitExplanation,
  type ActionContext, type Change, type Family, type Graph, type LocalRecord, type NodeDoc, type ResumeInput, type Route,
} from '../src/index.ts';

const DAY = 86_400_000;
const node = (id: string, requires: string[] = []): NodeDoc => ({
  id, title: id, book: { grade: 1, term: 1 }, requires, summary: '', example: '', keyPoints: [], quizzes: [],
});
const graph: Graph = buildGraph(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id, i, all) => node(id, i ? [all[i - 1]!] : [])), []);
const usable = (id: string) => id !== 'h';
const dayOf = (at: number) => `d${Math.floor(at / DAY)}`;

/** 一个家庭，时间自己拨 */
function home() {
  let records = new Map<string, LocalRecord>();
  let n = 0;
  const me = {
    now: 100 * DAY,
    kid: '',
    get family(): Family {
      return readFamily(records.values());
    },
    ctx: (): ActionContext => ({ now: me.now, day: dayOf(me.now), newId: () => `n${n++}` }),
    write(changes: Change[]) {
      for (const change of changes) {
        const key = `${change.type}/${change.id}`;
        records = new Map(records).set(key, applyChange(records.get(key), change, { at: me.now, device: 'x' }));
      }
      me.now += 1000;
    },
    quiz(id: string, wrong = 0, total = 3) {
      const result = finishQuiz(me.ctx(), me.family, {
        kid: me.kid, node: id, total, right: total - wrong, wrong: Array.from({ length: wrong }, () => ({ text: '错', asked: { prompt: '题' } })),
      });
      me.write(result.changes);
    },
    view: () =>
      createKidView({
        graph, grade: 1, progress: foldProgress(me.family.events), pace: 'std', now: me.now,
        mistakes: me.family.mistakes.filter((one) => one.fixedAt === null).map((one) => ({ node: one.node, careless: one.cause === 'slip' })),
      }),
    input(more: Partial<ResumeInput> = {}): ResumeInput {
      const view = me.view();
      return {
        view, usable, exists: () => true, placement: false, now: me.now,
        waiting: me.family.explanations.some((one) => one.review === null),
        tasks: me.family.tasks.filter((task) => task.doneAt === null),
        next: (used) => graph.nodes.find(({ id }) => !used.has(id) && view.star(id).state === 'unlearned')?.id,
        ...more,
      };
    },
    assign: (id: string, kind: 'quiz' | 'explain' = 'quiz') => me.write(assignTask(me.ctx(), me.family, { kid: me.kid, node: id, kind })),
    plan: () => planRoute(me.input()),
    save: (route: Pick<Route, 'steps' | 'later'>) => me.write(saveRoute(me.ctx(), me.kid, 'math', route)),
    resume: () => resumeRoute(me.family.routes[0]!, me.family, me.kid, me.input()),
  };
  const kid = saveKid(me.ctx(), me.family, { name: '小宝', grade: 1 });
  me.write(kid.changes);
  me.kid = kid.id;
  return me;
}
const brief = ({ steps }: Pick<Route, 'steps'>) => steps.map(({ kind, nodes }) => `${kind}:${nodes.join('')}`);

describe('排今天的路线', () => {
  it('刚开始用：学一颗新的，再讲给家长听', () => {
    expect(brief(home().plan())).toEqual(['learn:a', 'explain:a']);
  });
  it('四步都有时：先复习，再补错题，再学新的，最后讲；自动复习最多三颗', () => {
    const me = home();
    for (const id of ['a', 'b', 'c', 'd']) me.quiz(id);
    me.now += 20 * DAY;
    expect(me.view().visible.filter((id) => me.view().star(id).state === 'dim')).toHaveLength(3);
    me.write(recordMistake(me.ctx(), { kid: me.kid, node: 'e', source: 'exam', text: '错', cause: 'lost' }));
    expect(brief(me.plan())).toEqual([expect.stringMatching(/^review:...$/), 'mend:e', 'learn:f', 'explain:f']);
  });
  it('家长布置的先排进去；排不下的留到以后', () => {
    const me = home();
    me.quiz('a');
    for (const id of ['a', 'c', 'd', 'e', 'f']) me.assign(id);
    const route = me.plan();
    expect(brief(route)).toEqual(['review:a', 'learn:c', 'learn:d', 'learn:e']);
    expect(route.steps.every(({ assigned }) => assigned)).toBe(true);
    expect(route.later).toHaveLength(1);
  });
  it('还有讲解没评价时，不再自动加讲一讲；有摸底时不自动加别的', () => {
    const me = home();
    me.write(submitExplanation(me.ctx(), me.family, { kid: me.kid, node: 'a', way: 'talk', text: '' }));
    expect(brief(me.plan())).toEqual(['learn:a']);
    expect(brief(planRoute(me.input({ placement: true })))).toEqual(['placement:']);
  });
});

describe('走今天的路线', () => {
  it('做完一步往前走，没通过也算做过；中途退出接着做剩下的', () => {
    const me = home();
    for (const id of ['a', 'b']) me.quiz(id);
    me.now += 20 * DAY;
    me.save(me.plan());
    const route = () => me.resume().steps;
    const done = () => route().map((step) => stepDone(me.family, me.kid, step, usable));
    expect(brief(me.resume())).toEqual([expect.stringMatching(/^review:/), 'learn:c', 'explain:c']);
    me.quiz('a');
    expect(done()).toEqual([false, false, false]);
    expect(stepLeft(me.family, me.kid, route()[0]!, usable)).toEqual(['b']);
    me.quiz('b', 3);
    expect(done()).toEqual([true, false, false]);
    // 做完以后星星的状态变了，路线不重排
    me.quiz('c');
    me.write(submitExplanation(me.ctx(), me.family, { kid: me.kid, node: 'c', way: 'talk', text: '' }));
    expect(done()).toEqual([true, true, true]);
  });
  it('评价讲解写下的学习记录，不算做了题', () => {
    const me = home();
    me.save(me.plan());
    me.write(submitExplanation(me.ctx(), me.family, { kid: me.kid, node: 'a', way: 'talk', text: '' }));
    me.write(reviewExplanation(me.ctx(), me.family, me.family.explanations[0]!.id, { result: 'pass', checks: [] }));
    expect(me.resume().steps.map((step) => stepDone(me.family, me.kid, step, usable))).toEqual([false, true]);
  });
  it('没有题的知识点，讲过就算学过', () => {
    const me = home();
    const step = { kind: 'learn' as const, nodes: ['h'], at: me.now, assigned: false };
    expect(stepDone(me.family, me.kid, step, usable)).toBe(false);
    me.write(submitExplanation(me.ctx(), me.family, { kid: me.kid, node: 'h', way: 'talk', text: '' }));
    expect(stepDone(me.family, me.kid, step, usable)).toBe(true);
  });
  it('家长后来布置的排在后面，自动排的让位；撤回就不再列', () => {
    const me = home();
    me.save(me.plan());
    me.assign('d');
    me.assign('e');
    me.assign('f');
    expect(brief(me.resume())).toEqual(['learn:a', 'learn:d', 'learn:e', 'learn:f']);
    me.save(me.resume());
    me.write(cancelTask(me.family, { kid: me.kid, node: 'e', kind: 'quiz' }));
    expect(brief(me.resume())).toEqual(['learn:a', 'learn:d', 'learn:f']);
  });
  it('藏起来的知识点不再列；存的路线读得回来', () => {
    const me = home();
    me.save(me.plan());
    expect(me.family.routes[0]!.id).toBe(routeId(me.kid, dayOf(me.now), 'math'));
    expect(resumeRoute(me.family.routes[0]!, me.family, me.kid, me.input({ exists: (id) => id !== 'a' })).steps).toEqual([]);
  });
});

describe('学习情况', () => {
  const report = (me: ReturnType<typeof home>, length = 7) => {
    const days = (from: number) => Array.from({ length }, (_, i) => dayOf(me.now - (from + length - 1 - i) * DAY));
    return studyReport({ events: me.family.events, mistakes: me.family.mistakes, view: me.view(), days: days(0), before: days(length), dayOf });
  };
  it('刚开始用：不下结论', () => {
    expect(report(home())).toMatchObject({ active: 0, lit: 0, wrong: 0, weak: null, advice: null });
  });
  it('数得出学了几天、几道题、新点亮的和上一段比；复习旧的不算新点亮', () => {
    const me = home();
    me.quiz('a');
    me.now += 8 * DAY;
    me.quiz('a', 0, 5);
    me.quiz('b');
    me.now += DAY;
    const now = report(me);
    expect(now).toMatchObject({ active: 1, lit: 1, litBefore: 1 });
    expect(now.days.slice(-2)).toMatchObject([{ times: 2, questions: 8 }, { times: 0, questions: 0 }]);
  });
  it('以前的记录没有题数：说得出那天学了，不当成 0 道', () => {
    const me = home();
    me.write([{ type: 'event', id: 'old', kid: me.kid, fields: { node: 'a', at: me.now, day: dayOf(me.now), effect: 'pass' } }]);
    expect(report(me).days.at(-1)).toMatchObject({ times: 1, questions: null });
  });
  it('错得多、没订正的排前面，说得出根源；都是算错的不找根源', () => {
    const me = home();
    me.quiz('a');
    me.quiz('c', 3);
    me.quiz('d', 2);
    const { weak, wrong, fixed, causes, advice } = report(me);
    expect([wrong, fixed, causes.none]).toEqual([5, 0, 5]);
    expect(weak!.map(({ node, wrong, open }) => [node, wrong, open])).toEqual([['c', 3, 3], ['d', 2, 2]]);
    expect(weak![0]!.root!.id).toBe('b');
    expect(advice).not.toBeNull();
  });
  it('该复习了不算薄弱，只数今天轮到的几颗', () => {
    const me = home();
    for (const id of ['a', 'b', 'c', 'd', 'e']) me.quiz(id);
    me.now += 20 * DAY;
    expect(report(me, 30)).toMatchObject({ today: 3, weak: [] });
  });
  it('订正过的一道不算薄弱', () => {
    const me = home();
    me.quiz('a', 1);
    me.quiz('a');
    me.quiz('b');
    me.quiz('c');
    expect(report(me)).toMatchObject({ wrong: 1, fixed: 1, weak: [] });
  });
});
