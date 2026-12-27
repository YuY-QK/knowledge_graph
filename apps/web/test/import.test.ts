import {
  applyChange, buildGraph, readBook, readFamily, type Change, type LocalRecord, type NodeDoc,
} from '@kg/core';
import { describe, expect, it } from 'vitest';
import { hideExtra, planImport } from '../src/usecases/content/plan.ts';
import { blankTemplate, exportContent, NODE_COLUMNS, QUESTION_COLUMNS } from '../src/usecases/content/template.ts';
import { LABS } from '../src/usecases/content/labs.ts';
import { planUndo } from '../src/usecases/content/undo.ts';
import { BadWorkbook, readWorkbook, writeWorkbook, type Sheet } from '../src/usecases/content/xlsx.ts';

const doc = (id: string, title: string, requires: string[] = [], book: NodeDoc['book'] = { grade: 1, term: 1 }): NodeDoc => ({
  id, title, book, requires, summary: '原文', example: '例', keyPoints: ['一'], quizzes: [],
});
const preset = [doc('add9', '9加几'), doc('add5', '5、4、3、2加几', ['add9']), {
  ...doc('tens', '两位数加一位数', ['add9'], { grade: 1, term: 2 }),
  given: [{ id: 'g', prompt: '[a] + 3 = ？', answer: '[a+3]', wrong: [], vars: 'a=11~16', was: { prompt: '12 + 3 = ？', answer: '15' } }],
}];

/** 一台设备：导入以后写进记录，再读出来 */
function device() {
  const records = new Map<string, LocalRecord>();
  let n = 0;
  let at = 0;
  const write = (changes: Change[]) => {
    at += 1;
    for (const change of changes) {
      const key = `${change.type}/${change.id}`;
      records.set(key, applyChange(records.get(key), change, { at, device: 'd' }));
    }
  };
  const read = () => {
    const family = readFamily(records.values());
    return { family, graph: buildGraph(preset, family.patches, family.questions) };
  };
  const plan = (sheets: Sheet[]) => planImport(sheets, { preset, ...read(), subject: 'math', newId: () => `new${n++}` });
  const run = (sheets: Sheet[]) => {
    const found = plan(sheets);
    write(found.changes);
    return found;
  };
  return { write, read, plan, run, now: () => at, records: () => records.values(), titles: () => read().graph.nodes.map((node) => node.title) };
}

const sheet = (name: string, columns: Record<string, string>, rows: string[][]): Sheet => ({ name, rows: [Object.values(columns), ...rows], dates: new Set() });
const nodes = (...rows: string[][]) => sheet('知识点', NODE_COLUMNS, rows);
const questions = (...rows: string[][]) => sheet('题目', QUESTION_COLUMNS, rows);

describe('Excel 表格', () => {
  it('写出去再读回来一样，特殊字符、换行、空格子都在', async () => {
    const rows = [['a<b>&"c"', '', '第一行\n第二行'], ['', '1/2', ' 前后空格 ']];
    const [back] = await readWorkbook(writeWorkbook([{ name: '甲&乙', columns: [{ title: '一', width: 5 }, { title: '二', width: 5 }, { title: '三', width: 5 }], rows }]));
    expect(back!.name).toBe('甲&乙');
    expect(back!.rows).toEqual([['一', '二', '三'], rows[0], rows[1]]);
  });
  it('不是表格时说清楚', async () => {
    await expect(readWorkbook(new TextEncoder().encode('随便写的'))).rejects.toThrow(BadWorkbook);
    await expect(readWorkbook(new TextEncoder().encode('x'.repeat(500)))).rejects.toThrow('.xlsx');
  });
});

it('认得出各种写法的册别', () => {
  expect(['一年级上册', '一上', '5年级下', '五下', '初一上册', '七年级上', ' 六年级 下册 '].map((text) => readBook(text))).toEqual([
    { grade: 1, term: 1 }, { grade: 1, term: 1 }, { grade: 5, term: 2 }, { grade: 5, term: 2 }, { grade: 7, term: 1 }, { grade: 7, term: 1 }, { grade: 6, term: 2 },
  ]);
  expect(['一年级', '上册', '初四上', ''].map((text) => readBook(text))).toEqual([null, null, null, null]);
});

describe('导入', () => {
  const book = '二年级上册';
  const file = [
    nodes(['乘法的意义', book, '9加几、5、4、3、2加几', '几个几相加', '3 + 3 = 2 × 3', '一\n二'], ['乘法口诀', '', '乘法的意义', '', '', '']),
    questions(
      ['乘法的意义', '3 个 5 相加写成', '5 × 3', '5 + 3', '', '', '几个几用乘法', ''],
      ['', '[a] × [b] = ？', '[a*b]', '', '', '', '', 'a=2~9；b=2~9'],
      ['乘法口诀', '1/2 是几', '1/2', '', '', '', '', ''],
    ),
  ];

  it('加上知识点和题目；空着的册别、知识点和上一行一样；名字里有顿号也认得', () => {
    const d = device();
    const plan = d.run(file);
    expect(plan).toMatchObject({ nodes: { added: 2, updated: 0 }, questions: { added: 3 }, errors: [], warnings: [], extra: [] });
    const { graph, family } = d.read();
    expect(family.unreadable).toBe(0);
    const [meaning, table] = graph.nodes.slice(-2);
    expect(meaning).toMatchObject({ title: '乘法的意义', requires: ['add9', 'add5'], keyPoints: ['一', '二'], custom: true });
    expect(table).toMatchObject({ title: '乘法口诀', book: { grade: 2, term: 1 }, requires: [meaning!.id] });
    expect(meaning!.questions.map((question) => question.prompt)).toEqual(['3 个 5 相加写成', '[a] × [b] = ？']);
    expect(table!.questions[0]!.prompt).toBe('{1/2} 是几');
  });

  it('再导入一次什么都不变；改过的只更新改的地方', () => {
    const d = device();
    d.run(file);
    expect(d.plan(file)).toMatchObject({ nodes: { added: 0, updated: 0, same: 2 }, questions: { added: 0, updated: 0, same: 3 }, changes: [] });
    const changed = [
      nodes(['乘法的意义', '', '', '新的说明', '', '']),
      questions(['乘法的意义', '3 个 5 相加写成', '5×3', '5 + 3', '', '', '', '']),
    ];
    const plan = d.run(changed);
    expect(plan).toMatchObject({ nodes: { updated: 1 }, questions: { updated: 1, added: 0 }, errors: [] });
    const node = d.read().graph.nodes.find(({ title }) => title === '乘法的意义')!;
    expect(node).toMatchObject({ summary: '新的说明', example: '3 + 3 = 2 × 3', requires: ['add9', 'add5'], book: { grade: 2, term: 1 } });
    expect(node.questions[0]!.answer).toBe('5×3');
  });

  it('讲的关键词和参考讲解：写了才改；导出时自动来的空着', () => {
    const d = device();
    const row = (keywords: string, telling: string) => [nodes(['9加几', '一上', '', '', '', '', '', keywords, telling])];
    d.run(row('凑十、满十、1/2', '先看 1/2。'));
    expect(d.read().graph.byId.get('add9')).toMatchObject({ keywords: ['凑十', '满十', '{1/2}'], telling: '先看 {1/2}。', summary: '原文' });
    expect(d.plan(row('', '')).changes).toEqual([]);
  });

  it('知识讲解：一行一栏；写得不对的说清楚，别的照样导入；空着不改', () => {
    const d = device();
    const row = (lesson: string, summary = '') => [nodes(['9加几', '一上', '', summary, '', '', '', '', '', lesson])];
    d.run(row('是什么：先凑十\n容易弄错: 1/2'));
    expect(d.read().graph.byId.get('add9')!.lesson).toEqual([{ title: '是什么', text: '先凑十' }, { title: '容易弄错', text: '{1/2}' }]);
    expect(d.plan(row('')).changes).toEqual([]);
    const bad = d.run(row('没有栏目名', '新说明'));
    expect(bad.warnings.map(({ message }) => message)).toEqual([expect.stringContaining('知识讲解第 1 行')]);
    expect(d.read().graph.byId.get('add9')).toMatchObject({ summary: '新说明', lesson: [{ title: '是什么' }, { title: '容易弄错' }] });
  });

  it('自带的题里有的不再加，换成每次换数的也认得出原来的写法', () => {
    const plan = device().plan([questions(['两位数加一位数', '12 + 3 = ？', '15'], ['', '[a] + 3 = ？', '[a+3]', '', '', '', '', 'a=11~16'], ['', '12 + 4 = ？', '16'])]);
    expect(plan).toMatchObject({ questions: { added: 1, same: 2 }, errors: [] });
  });

  it('撤销以后和导入前一样，之后还能再导入', () => {
    const d = device();
    d.write([{ type: 'node', id: 'add9', kid: null, fields: { summary: '我改的' } }]);
    const before = d.read().graph;
    const plan = d.run([nodes(['9加几', '一年级下册', '', '文档里的', '', ''], ...file[0]!.rows.slice(1)), file[1]!]);
    expect(d.read().graph.byId.get('add9')).toMatchObject({ summary: '文档里的', book: { term: 2 } });
    d.write(plan.undo);
    expect(d.read().graph).toEqual(before);
    expect(d.run(file).nodes.added).toBe(2);
    expect(d.titles()).toContain('乘法口诀');
  });

  it('改到和预置一样，就不再算改过', () => {
    const d = device();
    d.run([nodes(['9加几', '一上', '', '别的', '', ''])]);
    expect(d.read().graph.byId.get('add9')!.changed).toBe(true);
    d.run([nodes(['9加几', '一上', '', '原文', '', ''])]);
    expect(d.read().graph.byId.get('add9')!.changed).toBe(false);
  });

  it('按文档里的先后排，预置的也跟着；没写到的列出来，可以一起藏', () => {
    const d = device();
    const plan = d.plan([nodes(['认识加法', '一上', '', '', '', ''], ['9加几', '', '', '', '', ''], ['凑十', '一上', '', '', '', ''])]);
    expect(plan).toMatchObject({ nodes: { added: 2, same: 1 } });
    expect(plan.extra.map(({ id }) => id)).toEqual(['add5']);
    const { changes, undo } = hideExtra(plan);
    d.write(changes);
    expect(d.titles()).toEqual(['认识加法', '9加几', '凑十', '两位数加一位数']);
    d.write(undo);
    expect(d.titles()).toEqual(['9加几', '5、4、3、2加几', '两位数加一位数']);
  });

  it('隔了几天再撤销：后来改过、用过的留着，别的都去掉', () => {
    const d = device();
    const before = d.titles();
    const { undo } = d.run([
      nodes(['甲', '一上'], ['乙', '一上', '甲'], ['丙', '一上'], ['丁', '一上'], ['戊', '一上'], ['9加几', '一上', '', '改过的说明']),
      questions(['甲', '甲的题', '1', '2'], ['乙', '乙的题', '1', '2'], ['丙', '丙的题', '1', '2'], ['丁', '丁的题', '1', '2']),
    ]);
    const at = d.now();
    const id = (title: string) => d.read().graph.nodes.find((node) => node.title === title)!.id;
    expect(planUndo(undo, at, d.records())).toEqual({ changes: undo, kept: { nodes: 0, questions: 0 } });

    // 孩子做过乙（乙要先会甲），家长改过丁的题，戊后来自己删掉了
    d.write([
      { type: 'event', id: 'e1', kid: 'k', fields: { kind: 'learned', node: id('乙'), at: 5 } },
      { type: 'question', id: d.read().graph.byId.get(id('丁'))!.questions[0]!.id, kid: null, fields: { hint: '想一想' } },
      { type: 'node', id: id('戊'), kid: null, deleted: true },
    ]);
    const later = planUndo(undo, at, d.records());
    expect(later.kept).toEqual({ nodes: 3, questions: 3 });
    d.write(later.changes);
    expect(d.titles().sort()).toEqual([...before, '甲', '乙', '丁'].sort());
    expect(d.read().graph.nodes.find((node) => node.title === '9加几')!.summary).not.toBe('改过的说明');
    expect(d.read().graph.issues).toEqual([]);
  });

  it('换到别的册的，不算没写到，不会被藏起来', () => {
    const d = device();
    const plan = d.plan([nodes(['5、4、3、2加几', '一上', '9加几'], ['9加几', '一上'], ['两位数加一位数', '二上'], ['别的', '一下'])]);
    expect(plan).toMatchObject({ extra: [], errors: [], warnings: [] });
    d.write(hideExtra(plan).changes);
    expect(d.titles()).toEqual(['9加几', '5、4、3、2加几', '别的', '两位数加一位数']);
  });

  it('有错的行说得出第几行、为什么，别的行照样导入', () => {
    const d = device();
    const plan = d.run([
      nodes(['一二三四五六七八九十一二三四五六七', '一上'], ['好的', '一上'], ['好的', '一上'], ['没有册', '一年级'], ['', '一上', '9加几']),
      questions(['没有的', '题', '1'], ['没有册', '题', '1'], ['好的', '题', '圆'], ['好的', '', '1'], ['好的', '[a]', '[a]', '', '', '', '', 'a=9~1'], ['好的', '1+1', '2'], ['好的', '1+1', '2']),
    ]);
    expect(plan.errors.map(({ sheet: name, row, message }) => `${name}${row}${message}`)).toEqual([
      expect.stringMatching(/^知识点2.*16 个字/), expect.stringMatching(/^知识点4.*第 3 行重名/), expect.stringMatching(/^知识点5.*看不懂/), expect.stringMatching(/^知识点6没有写名字/),
      expect.stringMatching(/^题目2找不到/), expect.stringMatching(/^题目3.*有错/), expect.stringMatching(/^题目4.*错误答案/), expect.stringMatching(/^题目5请写题目/),
      expect.stringMatching(/^题目6.*不大于/), expect.stringMatching(/^题目8和第 7 行/),
    ]);
    expect(plan).toMatchObject({ nodes: { added: 1 }, questions: { added: 1 } });
  });

  it('前置找不到、太晚学、绕成圈：说出来，不写进去', () => {
    const d = device();
    const plan = d.run([nodes(['甲', '一上', '没有的；两位数加一位数；乙'], ['乙', '一上', '甲'])]);
    expect(plan.errors).toEqual([]);
    const said = plan.warnings.map(({ message }) => message);
    expect(said).toHaveLength(3);
    for (const why of ['“没有的”找不到', '比它还晚学', '绕成了圈']) expect(said).toContainEqual(expect.stringContaining(why));
    expect(d.read().graph.issues).toEqual([]);
  });

  it('动手做：认名字，空着不改，写不用就去掉；认不出的提醒', () => {
    const d = device();
    const lab = () => d.read().graph.byId.get('add9')!.lab;
    const row = (name: string) => [nodes(['9加几', '一上', '', '', '', '', name])];
    const ten = LABS.find((one) => one.page === '凑十法：20以内进位加法')!;
    const plan = d.run(row(ten.title));
    expect([plan.nodes.updated, lab()]).toEqual([1, ten.id]);
    expect(d.plan(row('')).changes).toEqual([]);
    expect(d.plan(row('没有的'))).toMatchObject({ changes: [], errors: [], warnings: [{ row: 2, message: expect.stringContaining('没有的') }] });
    d.write(plan.undo);
    expect(lab()).toBeUndefined();
    expect(d.plan(row('不用')).changes).toEqual([]);
    // 以前的表格写的是整页的名字：自带的知识点已经配好了，不跟着改
    expect(d.plan(row('认识钟表'))).toMatchObject({ changes: [], warnings: [] });
    d.run(row(ten.title));
    d.run(row('不用'));
    expect([lab() ?? '', d.read().graph.byId.get('add9')!.changed]).toEqual(['', false]);
    expect(d.run([nodes(['新的', '一上', '', '', '', '', '不用'])]).nodes.added).toBe(1);
  });

  it('孩子怎么答：能写自己填；已经有的题空着就不改；填不了的说清楚', () => {
    const d = device();
    const fill = () => d.read().graph.byId.get('add9')!.questions.map((question) => question.fill === true);
    const row = (way: string, answer = '14') => [questions(['9加几', '9 + 5 = ？', answer, '', '', '', '', '', way])];
    const plan = d.run(row('自己填'));
    expect([plan.questions.added, fill()]).toEqual([1, [true]]);
    expect(d.plan(row('')).changes).toEqual([]);
    d.run(row('从选项里选'));
    expect(fill()).toEqual([false]);
    d.write(d.run(row('自己填')).undo);
    expect(fill()).toEqual([false]);
    expect(d.plan(row('随便')).errors[0]!.message).toContain('自己填');
    expect(d.plan([questions(['9加几', '哪个大', '左边', '右边', '', '', '', '', '自己填'])]).errors[0]!.message).toContain('没有数');
  });

  it('藏起来的，文档里写到就放回来', () => {
    const d = device();
    d.write([{ type: 'node', id: 'add5', kid: null, fields: { hidden: true } }]);
    const plan = d.run([nodes(['5、4、3、2加几', '一上'])]);
    expect(plan.nodes.updated).toBe(1);
    expect(d.titles()).toContain('5、4、3、2加几');
    d.write(plan.undo);
    expect(d.titles()).not.toContain('5、4、3、2加几');
  });

  it('列可以换顺序、少几列；标题带星号也认；没有标题行说清楚', () => {
    const d = device();
    const swapped: Sheet = { name: '我的知识点', rows: [['给孩子的'], ['哪一册*', '名字（必填）'], ['一上', '新的']], dates: new Set() };
    expect(d.plan([swapped])).toMatchObject({ nodes: { added: 1 }, errors: [] });
    expect(() => d.plan([{ ...swapped, rows: [['一上', '新的']] }])).toThrow('标题行');
    expect(() => d.plan([{ ...swapped, name: 'Sheet1' }])).toThrow('找不到');
  });

  it('空白模板里的示例会跳过；导出再导入什么都不变', async () => {
    const d = device();
    const blank = d.plan(await readWorkbook(blankTemplate()));
    expect(blank).toMatchObject({ changes: [], errors: [], nodes: { added: 0 } });
    d.run(file);
    const { graph } = d.read();
    expect(d.plan(await readWorkbook(exportContent(graph)))).toMatchObject({ changes: [], errors: [], warnings: [], nodes: { same: 5 }, questions: { same: 3 } });
  });

  it('单词和句子：填了就写进去，写错了说一声；没改过的再导入不算改', async () => {
    const d = device();
    const words: Sheet = { name: '知识点', rows: [['名字', '哪一册', '单词', '句子'], ['动物', '五上', '*cat 猫\ndog 狗', 'It is a cat. 它是一只猫。']], dates: new Set() };
    d.run([words]);
    const made = () => [...d.read().graph.byId.values()].find(({ title }) => title === '动物')!;
    expect(made()).toMatchObject({ words: [{ en: 'cat', zh: '猫', spell: true }, { en: 'dog', zh: '狗' }], sentences: [{ en: 'It is a cat.', zh: '它是一只猫。' }] });
    expect(d.plan([words]).changes).toEqual([]);
    expect(d.plan(await readWorkbook(exportContent(d.read().graph))).changes).toEqual([]);
    const broken = d.plan([{ ...words, rows: [words.rows[0]!, ['动物', '五上', 'cat', '']] }]);
    expect(broken.warnings[0]!.message).toContain('单词第 1 行');
    expect(broken.changes).toEqual([]);
  });
});
