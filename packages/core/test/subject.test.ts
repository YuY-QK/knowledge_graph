import { describe, expect, it } from 'vitest';
import {
  applyChange, buildGraph, openPlacement, readFamily, saveKid, saveNode, startPlacement, subjectFamily, subjectGraph, subjectOf,
  type ActionContext, type Change, type LocalRecord, type NodeDoc, type Subject,
} from '../src/index.ts';

const node = (id: string, subject?: Subject, requires: string[] = [], title = id): NodeDoc => ({
  id, ...(subject && { subject }), title, book: { grade: 1, term: 1 }, requires, summary: '', example: '', keyPoints: [], quizzes: [],
});

/** 两个数学、两个科学，m2 要先会 m1，s2 要先会 s1 */
const preset = [node('m1'), node('m2', undefined, ['m1']), node('s1', 'science'), node('s2', 'science', ['s1'])];

function device() {
  const records = new Map<string, LocalRecord>();
  let at = 0;
  let n = 0;
  const ctx = (): ActionContext => ({ now: at, day: '2026-12-25', newId: () => `id${n++}` });
  const write = (changes: Change[]) => {
    at += 1;
    for (const change of changes) {
      const key = `${change.type}/${change.id}`;
      records.set(key, applyChange(records.get(key), change, { at, device: 'd' }));
    }
  };
  const family = () => readFamily(records.values());
  return { ctx, write, family };
}

describe('学科', () => {
  it('没写学科的都算数学', () => {
    expect(subjectOf(node('m1'))).toBe('math');
    expect(subjectOf(node('s1', 'science'))).toBe('science');
  });

  it('一个学科只看自己的知识点，藏起来的也留着', () => {
    const graph = buildGraph(preset, [{ id: 's2', fields: {}, hidden: true }]);
    const science = subjectGraph(graph, 'science');
    expect(science.nodes.map(({ id }) => id)).toEqual(['s1']);
    expect([...science.byId.keys()].sort()).toEqual(['s1', 's2']);
    expect(subjectGraph(graph, 'math').nodes.map(({ id }) => id)).toEqual(['m1', 'm2']);
  });

  it('前置不跨学科：连到别的学科的不算，说得出是哪条', () => {
    const graph = buildGraph(preset, [{ id: 's1', fields: { requires: ['m1'] } }]);
    expect(graph.byId.get('s1')!.requires).toEqual([]);
    expect(graph.issues).toEqual([{ kind: 'subject', node: 's1', requires: 'm1' }]);
    expect(subjectGraph(graph, 'science').issues).toHaveLength(1);
    expect(subjectGraph(graph, 'math').issues).toHaveLength(0);
  });

  it('以前自己加的和自带的同名同册，只在同一个学科里认成一个', () => {
    const named = [node('m1', undefined, [], '观察'), node('s1', 'science', [], '观察')];
    const patches = [{ id: 'mine', fields: { subject: 'science' as const, title: '观察', book: { grade: 1, term: 1 as const } } }];
    const graph = buildGraph(named, patches);
    expect(graph.idOf.get('s1')).toBe('mine');
    expect(graph.idOf.has('m1')).toBe(false);
  });

  it('学习记录、任务、错题、讲解、摸底按学科分开；不知道是哪个知识点的算数学', () => {
    const d = device();
    const { id: kid, changes } = saveKid(d.ctx(), d.family(), { name: '小宝', grade: 1 });
    d.write(changes);
    const event = (id: string, at: string): Change => ({ type: 'event', id, kid, fields: { node: at, at: 1, day: '2026-12-25', effect: 'pass' } });
    d.write([event('e1', 'm1'), event('e2', 's1'), event('e3', 'gone')]);
    d.write(startPlacement(d.ctx(), d.family(), { kid: { id: kid, grade: 1 }, book: { grade: 1, term: 1 }, subject: 'science' }));
    const graph = buildGraph(preset, []);
    const science = subjectFamily(d.family(), graph, 'science');
    const math = subjectFamily(d.family(), graph, 'math');
    expect(science.events.map(({ id }) => id)).toEqual(['e2']);
    expect(math.events.map(({ id }) => id).sort()).toEqual(['e1', 'e3']);
    expect(science.placements).toHaveLength(1);
    expect(math.placements).toHaveLength(0);
    expect(science.kids).toEqual(math.kids);
  });

  it('摸底每个学科各有一个没做完的；以前布置的没写学科，是数学', () => {
    const d = device();
    const { id: kid, changes } = saveKid(d.ctx(), d.family(), { name: '小宝', grade: 1 });
    d.write(changes);
    const one = { id: kid, grade: 1 };
    const book = { grade: 1, term: 1 } as const;
    d.write(startPlacement(d.ctx(), d.family(), { kid: one, book, subject: 'math' }));
    expect(startPlacement(d.ctx(), d.family(), { kid: one, book, subject: 'math' })).toEqual([]);
    d.write(startPlacement(d.ctx(), d.family(), { kid: one, book, subject: 'science' }));
    expect(openPlacement(d.family(), kid, 'science')?.subject).toBe('science');
    expect(openPlacement(d.family(), kid, 'math')?.subject).toBe('math');
    // 加学科以前存的摸底
    d.write([{ type: 'placement', id: 'old', kid, fields: { grade: 1, term: 1, limit: 12, answers: [], at: 0, doneAt: 5, appliedAt: null } }]);
    expect(d.family().placements.find(({ id }) => id === 'old')?.subject).toBe('math');
  });

  it('新建的知识点记着学科；名字只在同一个学科里不能重复；改的时候学科不变', () => {
    const d = device();
    const graph = () => buildGraph(preset, d.family().patches);
    const doc = { title: 'm1', book: { grade: 1, term: 1 as const }, requires: [], summary: '', example: '', keyPoints: [], quizzes: [] };
    expect(() => saveNode(d.ctx(), graph(), { doc })).toThrow('已经有叫这个名字的了');
    const { id, changes } = saveNode(d.ctx(), graph(), { doc: { ...doc, subject: 'science' } });
    d.write(changes);
    expect(graph().byId.get(id)).toMatchObject({ subject: 'science', title: 'm1', custom: true });
    // 科学的不能拿数学的当前置
    expect(() => saveNode(d.ctx(), graph(), { id, doc: { ...doc, requires: ['m2'] } })).toThrow('别的学科');
    d.write(saveNode(d.ctx(), graph(), { id, doc: { ...doc, subject: 'math', summary: '改了说明' } }).changes);
    expect(graph().byId.get(id)).toMatchObject({ subject: 'science', summary: '改了说明' });
  });
});
