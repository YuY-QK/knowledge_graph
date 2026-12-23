import { describe, expect, it } from 'vitest';
import {
  applyChange, buildGraph, deleteNode, eraseAll, eraseKid, hideNode, linkProblem, mapNodes, mergeRecords, placeProblem, readFamily, removeLink, restoreNode, saveLink, saveNode,
  saveNote, saveQuestion, saveQuizzes, titleProblem, addMistake, assignTask, currentTasks, finishQuiz, fixMistake, foldProgress, hasOpenTask, removeMistake, reviewExplanation, saveKid,
  ownTemplate, removeTemplate, saveRule, saveTemplate, submitExplanation, templateNameProblem, templateUsers,
  type ActionContext, type Change, type Family, type Graph, type LocalRecord, type NodeDoc, type NodeInput, type TemplateInput,
} from '../src/index.ts';

const doc = (id: string, requires: string[] = [], term: 1 | 2 = 1): NodeDoc => ({
  id, title: `名字${id}`, book: { grade: 1, term }, requires, summary: '原文', example: '例', keyPoints: ['一', '二'], quizzes: [],
});
const preset = [doc('a'), doc('b', ['a']), doc('c', ['b']), doc('d', [], 2)];

function device(name = 'd') {
  const records = new Map<string, LocalRecord>();
  let n = 0;
  let at = 1000;
  const read = () => {
    const family = readFamily(records.values());
    return { family, graph: buildGraph(preset, family.patches, family.questions, family.templates) };
  };
  const act = <T extends Change[] | { changes: Change[] }>(decide: (ctx: ActionContext, family: Family, graph: Graph) => T): T => {
    at += 1;
    const { family, graph } = read();
    const result = decide({ now: at, day: '2026-12-22', newId: () => `${name}${n++}` }, family, graph);
    for (const change of Array.isArray(result) ? result : result.changes) {
      const key = `${change.type}/${change.id}`;
      records.set(key, applyChange(records.get(key), change, { at, device: name }));
    }
    return result;
  };
  return { records, read, act };
}
const input = (graph: Graph, id: string, change: Partial<NodeInput> = {}): NodeInput => {
  const { title, book, declaredRequires, summary, example, keyPoints, quizzes } = graph.byId.get(id)!;
  return { title, book, requires: declaredRequires, summary, example, keyPoints, quizzes, ...change };
};

describe('改知识点', () => {
  it('只存改过的；改回原样、恢复原文以后不算改过，之后还能再改', () => {
    const d = device();
    d.act((ctx, _, graph) => saveNode(ctx, graph, { id: 'a', doc: input(graph, 'a', { example: ' 新的例子 ' }) }));
    expect(d.records.get('node/a')!.fields).toEqual({ example: '新的例子' });
    expect(d.read().graph.byId.get('a')).toMatchObject({ example: '新的例子', summary: '原文', changed: true });
    d.act((ctx, _, graph) => saveNode(ctx, graph, { id: 'a', doc: input(graph, 'a', { example: '例' }) }));
    expect(d.read().graph.byId.get('a')!.changed).toBe(false);

    d.act((ctx, _, graph) => saveNode(ctx, graph, { id: 'a', doc: input(graph, 'a', { title: '改名', keyPoints: ['三', ' '] }) }));
    d.act(() => hideNode('a', true));
    d.act(() => restoreNode('a'));
    expect(d.read().graph).toEqual(buildGraph(preset, [{ id: 'a', hidden: false, fields: {} }]));
    d.act((ctx, _, graph) => saveNode(ctx, graph, { id: 'a', doc: input(graph, 'a', { title: '再改' }) }));
    expect(d.read().graph.byId.get('a')!.title).toBe('再改');
  });

  it('新建的排在最后；藏起来后前置接到上一层', () => {
    const d = device();
    const { id } = d.act((ctx, _, graph) => saveNode(ctx, graph, { doc: { ...input(graph, 'a'), title: ' 新的 ', requires: ['b'] } }));
    expect(d.read().graph.nodes.map((node) => node.id)).toEqual(['a', 'b', 'c', id, 'd']);
    expect(d.read().graph.byId.get(id)).toMatchObject({ title: '新的', custom: true, original: null });
    d.act(() => hideNode('b', true));
    expect(d.read().graph.byId.get(id)!.requires).toEqual(['a']);
  });

  it('名字、册别、前置不合理时说清楚', () => {
    const { graph } = device().read();
    expect(titleProblem(graph, ' ')).toContain('名字');
    expect(titleProblem(graph, '一'.repeat(17))).toContain('16');
    expect(titleProblem(graph, '名字a')).toContain('已经有');
    expect(titleProblem(graph, '名字a', 'a')).toBeNull();
    expect(placeProblem(graph, 'a', { book: { grade: 1, term: 1 }, requires: ['c'] })).toContain('不能反过来');
    expect(placeProblem(graph, 'a', { book: { grade: 1, term: 1 }, requires: ['d'] })).toContain('晚学');
    expect(placeProblem(graph, 'a', { book: { grade: 1, term: 2 }, requires: [] })).toContain('「名字b」要先会它');
    expect(placeProblem(graph, undefined, { book: { grade: 1, term: 2 }, requires: ['c'] })).toBeNull();
    expect(() => saveNode({ now: 1, day: '', newId: () => 'x' }, graph, { doc: { ...input(graph, 'a') } })).toThrow('已经有');
  });

  it('删掉自己新建的：题、连线、补充一起删，要先会它的接到上一层；预置的不能删', () => {
    const d = device();
    const { id } = d.act((ctx, _, graph) => saveNode(ctx, graph, { doc: { ...input(graph, 'a'), title: '中间', requires: ['a'] } }));
    const last = d.act((ctx, _, graph) => saveNode(ctx, graph, { doc: { ...input(graph, 'a'), title: '最后', requires: [id, 'b'] } })).id;
    d.act((ctx, _, graph) => saveQuestion(ctx, graph.byId.get(id)!, { prompt: '题', answer: '1', wrong: [] }));
    d.act((ctx, family, graph) => saveLink(ctx, graph, family, { from: id, to: 'c', kind: 'similar', text: '' }));
    d.act((ctx) => saveNote(ctx, id, '补充'));
    d.act((_, family, graph) => deleteNode(graph, family, id));
    const { graph, family } = d.read();
    expect(graph.byId.has(id)).toBe(false);
    expect(graph.byId.get(last)!.requires).toEqual(['a', 'b']);
    expect(graph.issues).toEqual([]);
    expect([family.questions, family.links, family.notes]).toEqual([[], [], []]);
    expect(() => deleteNode(graph, family, 'a')).toThrow('藏起来');
  });

  it('题目按出题的先后排；自动题型换回原样不算改过', () => {
    const d = device();
    for (const prompt of ['一', '二']) d.act((ctx, _, graph) => saveQuestion(ctx, graph.byId.get('a')!, { prompt, answer: ' 1 ', wrong: ['2'], hint: '' }));
    const [first] = d.read().graph.byId.get('a')!.questions;
    d.act((ctx, _, graph) => saveQuestion(ctx, graph.byId.get('a')!, { ...first!, prompt: '一改' }));
    expect(d.read().graph.byId.get('a')!.questions.map(({ prompt, answer }) => prompt + answer)).toEqual(['一改1', '二1']);
    d.act((_, __, graph) => saveQuizzes(graph.byId.get('a')!, [{ template: 't', params: {} }]));
    expect(d.read().graph.byId.get('a')!.changed).toBe(true);
    d.act((_, __, graph) => saveQuizzes(graph.byId.get('a')!, []));
    expect(d.read().graph.byId.get('a')!.changed).toBe(false);
  });
});

it('每个知识点都有好几个前置时，也马上算得出星图', () => {
  const dense = Array.from({ length: 120 }, (_, i) => doc(`n${i}`, i < 3 ? [] : [0, 1, 2].map((k) => `n${(Math.floor(i / 3) - 1) * 3 + k}`)));
  const start = performance.now();
  expect(mapNodes(buildGraph(dense, []), [], 3)).toHaveLength(120);
  expect(performance.now() - start).toBeLessThan(500);
});

describe('连线', () => {
  it('普通连线两点之间只有一条；“先会”改的是前置', () => {
    const d = device();
    d.act((ctx, family, graph) => saveLink(ctx, graph, family, { from: 'a', to: 'd', kind: 'similar', text: ' 说明 ' }));
    const { family, graph } = d.read();
    expect(family.links).toMatchObject([{ from: 'a', to: 'd', kind: 'similar', text: '说明' }]);
    expect(linkProblem(graph, family, { from: 'd', to: 'a', kind: 'uses' })).toContain('已经连过');
    expect(linkProblem(graph, family, { from: 'a', to: 'a', kind: 'uses' })).toContain('自己');
    expect(linkProblem(graph, family, { from: 'a', to: 'b', kind: 'before' })).toContain('已经');
    expect(linkProblem(graph, family, { from: 'c', to: 'a', kind: 'before' })).toContain('不能反过来');
    expect(linkProblem(graph, family, { from: 'd', to: 'a', kind: 'before' })).toContain('晚学');
    d.act((ctx, f, g) => saveLink(ctx, g, f, { from: 'a', to: 'd', kind: 'before', text: '' }));
    expect(d.read().graph.byId.get('d')!.requires).toEqual(['a']);
    d.act((_, f) => removeLink(f.links[0]!));
    expect(d.read().family.links).toEqual([]);
  });
});

describe('讲一讲和错题', () => {
  const start = () => {
    const d = device();
    const kid = d.act((ctx, family) => saveKid(ctx, family, { name: '小宝', grade: 1 })).id;
    return { ...d, kid };
  };
  it('交了任务就完成；讲明白了就点亮，两边都点通过也只算一次', () => {
    const { act, read, kid } = start();
    act((ctx, family) => assignTask(ctx, family, { kid, node: 'a', kind: 'explain' }));
    act((ctx, family) => submitExplanation(ctx, family, { kid, node: 'a', mode: 'text', text: ' 讲 ' }));
    expect(hasOpenTask(read().family, kid, 'a', 'explain')).toBe(false);
    const [one] = read().family.explanations;
    expect(one).toMatchObject({ text: '讲', status: 'waiting' });
    for (let i = 0; i < 2; i++) act((ctx, family) => reviewExplanation(ctx, family, one!, { clear: true, checks: [{ text: '一', ok: true }] }));
    const { family } = read();
    expect(family.explanations).toMatchObject([{ status: 'clear', checks: [{ text: '一', ok: true }] }]);
    expect(family.events).toHaveLength(1);
    expect(foldProgress(family.events).get('a')).toMatchObject({ learned: true, level: 1 });
  });
  it('再练练：重新布置，不点亮；没写字不能交', () => {
    const { act, read, kid } = start();
    act((ctx, family) => submitExplanation(ctx, family, { kid, node: 'a', mode: 'talk', text: '忽略' }));
    expect(read().family.explanations[0]!.text).toBe('');
    act((ctx, family) => reviewExplanation(ctx, family, family.explanations[0]!, { clear: false, checks: [] }));
    expect(read().family.events).toEqual([]);
    expect(currentTasks(read().family, kid, () => false)).toMatchObject([{ kind: 'explain', node: 'a' }]);
    expect(() => act((ctx, family) => submitExplanation(ctx, family, { kid, node: 'a', mode: 'text', text: ' ' }))).toThrow();
  });
  it('错题：记下、订正、删除；做题全对也算订正', () => {
    const { act, read, kid } = start();
    const add = (text: string) => act((ctx) => addMistake(ctx, { kid, node: 'a', source: 'exam', text }));
    add('一');
    add('二');
    add('三');
    act((ctx, family) => fixMistake(ctx, family.mistakes.find(({ text }) => text === '一')!));
    act((_, family) => removeMistake(family.mistakes.find(({ text }) => text === '二')!));
    expect(read().family.mistakes.map(({ text, fixedAt }) => [text, fixedAt !== null]).sort()).toEqual([['一', true], ['三', false]].sort());
    act((ctx, family) => finishQuiz(ctx, family, { kid, node: 'a', total: 3, right: 3, wrong: [] }));
    expect(read().family.mistakes.every(({ fixedAt }) => fixedAt !== null)).toBe(true);
  });
  it('学习规则存下来就生效', () => {
    const { act, read } = start();
    act(() => saveRule('quizCount', 8));
    act(() => saveRule('pass', 'one'));
    expect(read().family.rules).toMatchObject({ quizCount: 8, pass: 'one', pace: 'std' });
  });
});

describe('删除和合并', () => {
  const filled = () => {
    const d = device();
    const [one, two] = ['大', '小'].map((name) => d.act((ctx, family) => saveKid(ctx, family, { name, grade: 1 })).id) as [string, string];
    for (const kid of [one, two]) {
      d.act((ctx, family) => assignTask(ctx, family, { kid, node: 'a', kind: 'explain' }));
      d.act((ctx, family) => submitExplanation(ctx, family, { kid, node: 'a', mode: 'text', text: '讲' }));
      d.act((ctx) => addMistake(ctx, { kid, node: 'a', source: 'note', text: '错' }));
      d.act((ctx, family) => finishQuiz(ctx, family, { kid, node: 'a', total: 3, right: 3, wrong: [] }));
    }
    d.act((ctx, _, graph) => saveNode(ctx, graph, { id: 'a', doc: input(graph, 'a', { title: '改名' }) }));
    d.act((ctx, _, graph) => saveNode(ctx, graph, { doc: { ...input(graph, 'a'), title: '新的' } }));
    d.act(() => saveRule('quizCount', 8));
    return { ...d, one, two };
  };
  it('删除孩子：只少他的，另一个一条不少，内容不留', () => {
    const { act, read, records, one, two } = filled();
    const before = read().family;
    act(() => eraseKid(records.values(), one));
    const { family, graph } = read();
    expect(family.kids.map(({ id }) => id)).toEqual([two]);
    for (const list of ['events', 'tasks', 'mistakes', 'explanations'] as const) {
      expect(family[list]).toEqual(before[list].filter(({ kid }) => kid === two));
      expect(before[list].some(({ kid }) => kid === one)).toBe(true);
    }
    expect(graph.byId.get('a')!.title).toBe('改名');
    expect([...records.values()].filter(({ kid, id }) => kid === one || id === one).every(({ deleted, fields }) => deleted && Object.keys(fields).length === 0)).toBe(true);
  });
  it('清空：什么都不剩，之后预置的知识点和规则还能再改', () => {
    const { act, read, records } = filled();
    act(() => eraseAll(records.values(), new Set(preset.map(({ id }) => id))));
    const { family, graph } = read();
    expect(family).toMatchObject({ kids: [], events: [], tasks: [], mistakes: [], explanations: [], questions: [], rules: { quizCount: 3 }, unreadable: 0 });
    expect(graph.nodes.map(({ title }) => title)).toEqual(preset.map(({ title }) => title));
    act((ctx, _, g) => saveNode(ctx, g, { id: 'a', doc: input(g, 'a', { title: '又改' }) }));
    act(() => saveRule('quizCount', 5));
    expect(read().graph.byId.get('a')!.title).toBe('又改');
    expect(read().family.rules.quizCount).toBe(5);
  });
  it('合并：各改各的都留下，同一处以后改的为准，先后顺序不影响，删除优先', () => {
    const base = applyChange(undefined, { type: 't', id: '1', kid: null, fields: { x: 0, y: 0 } }, { at: 1, device: 'a' });
    const a = applyChange(base, { type: 't', id: '1', kid: null, fields: { x: 1, z: 1 } }, { at: 5, device: 'a' });
    const b = applyChange(base, { type: 't', id: '1', kid: null, fields: { x: 2, y: 2 } }, { at: 4, device: 'b' });
    const c = applyChange(base, { type: 't', id: '1', kid: null, fields: { x: 3 } }, { at: 5, device: 'c' });
    expect(mergeRecords(a, b).fields).toEqual({ x: 1, y: 2, z: 1 });
    for (const [one, two] of [[a, b], [a, c], [b, c]] as const) expect(mergeRecords(one, two)).toEqual(mergeRecords(two, one));
    expect(mergeRecords(mergeRecords(a, b), c)).toEqual(mergeRecords(a, mergeRecords(b, c)));
    const gone = applyChange(b, { type: 't', id: '1', kid: null, deleted: true }, { at: 2, device: 'b' });
    expect(mergeRecords(a, gone).deleted).toBe(true);
    expect(mergeRecords(gone, a).deleted).toBe(true);
  });
});

describe('自己做的模板', () => {
  const template = (name: string): TemplateInput => ({
    name, card: { summary: '说明', keyPoints: ['一'] },
    body: { kind: 'number', numbers: [{ letter: 'a', label: '', unit: '', min: 1, max: 9, places: 0 }], rules: '', prompt: '[a]', answer: '[a]', wrong: [], hint: '', visual: null },
  });

  it('存了读得回来，按先后排；知识点只带用到的那几个', () => {
    const d = device();
    const first = d.act((ctx, family) => saveTemplate(ctx, family, template(' 第一个 '))).id;
    const second = d.act((ctx, family) => saveTemplate(ctx, family, template('第二个'))).id;
    expect(d.read().family.templates).toMatchObject([{ ...template('第一个'), id: first, order: 0 }, { id: second, order: 1 }]);
    d.act((_, __, graph) => saveQuizzes(graph.byId.get('a')!, [{ template: ownTemplate(second), params: {} }]));
    expect(d.read().graph.byId.get('a')!.templates.map(({ id }) => id)).toEqual([second]);
    expect(templateUsers(d.read().graph, second).map(({ id }) => id)).toEqual(['a']);
    d.act((ctx, family) => saveTemplate(ctx, family, { ...template('改名'), id: second }));
    expect(d.read().graph.byId.get('a')!.templates[0]).toMatchObject({ name: '改名', order: 1 });
  });

  it('名字不能空、不能重', () => {
    const d = device();
    const { id } = d.act((ctx, family) => saveTemplate(ctx, family, template('甲')));
    const { family } = d.read();
    expect(templateNameProblem(family, ' ')).toContain('名字');
    expect(templateNameProblem(family, '甲')).toContain('已经有');
    expect(templateNameProblem(family, '甲', id)).toBeNull();
    expect(() => saveTemplate({ now: 1, day: '', newId: () => 'x' }, family, template('甲'))).toThrow('已经有');
  });

  it('删掉后，用到它的知识点不再出它的题，别的题留着，藏起来的也一样', () => {
    const d = device();
    const { id } = d.act((ctx, family) => saveTemplate(ctx, family, template('甲')));
    const other = { template: 'compose', params: {} };
    for (const node of ['a', 'b']) d.act((_, __, graph) => saveQuizzes(graph.byId.get(node)!, [other, { template: ownTemplate(id), params: { a: [1, 2] } }]));
    d.act(() => hideNode('b', true));
    d.act((_, __, graph) => removeTemplate(graph, id));
    const { family, graph } = d.read();
    expect(family.templates).toEqual([]);
    expect(['a', 'b'].map((node) => graph.byId.get(node)!.quizzes)).toEqual([[other], [other]]);
  });

  it('读不懂的模板不影响别的', () => {
    const d = device();
    d.act(() => [{ type: 'template', id: 'x', kid: null, fields: { name: '坏的', order: 0, summary: '', keyPoints: [], body: { kind: '没有这一类' } } }]);
    d.act((ctx, family) => saveTemplate(ctx, family, template('好的')));
    expect(d.read().family).toMatchObject({ templates: [{ name: '好的' }], unreadable: 1 });
  });
});
