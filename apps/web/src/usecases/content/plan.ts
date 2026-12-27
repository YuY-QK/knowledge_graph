// 导入：先算出要改什么、哪里不对，给家长看过再存。同一份文档再导入一次，不会重复添加
import {
  bookName, bookOrder, buildGraph, hideNode, lastOrder, readBook, readLesson, readSentences, readWords, same, sentencesText, splitKeywords, titleProblem, wordsText,
  type Change, type Family, type Graph, type GraphNode, type Json, type NodeDoc, type NodePatch, type OwnQuestion, type QuestionDoc, type Subject,
} from '@kg/core';
import { ownProblem, tidyFractions } from '@kg/templates';
import { findLabByTitle } from './labs.ts';
import { NO_LAB, NODE_COLUMNS, NODE_SHEET, QUESTION_COLUMNS, QUESTION_SHEET, SAMPLE, WAYS } from './template.ts';
import { BadWorkbook, type Sheet } from './xlsx.ts';

export interface RowMessage {
  sheet: string;
  /** 表格里的行号，从 1 开始 */
  row: number;
  message: string;
}
interface Counts {
  added: number;
  updated: number;
  same: number;
}
export interface ImportPlan {
  nodes: Counts;
  questions: Counts;
  /** 新加的和更新的知识点名字 */
  titles: { added: string[]; updated: string[] };
  /** 这几行有错，不会导入 */
  errors: RowMessage[];
  /** 会导入，但有要留意的地方 */
  warnings: RowMessage[];
  /** 文档里写到的那几册中，应用里有、文档里没有的 */
  extra: GraphNode[];
  changes: Change[];
  /** 撤销这次导入 */
  undo: Change[];
}

type Row<K extends string> = Record<K, string> & { row: number };

const plain = (text: string) => text.replace(/[\s*＊]/g, '').replace(/[（(].*[)）]$/, '');

/** 按标题找列：可以换顺序、多几列；前 10 行里找标题行 */
function readRows<K extends string>(sheet: Sheet, columns: Record<K, string>, needed: NoInfer<K>[], errors: RowMessage[]): Row<K>[] {
  const keys = Object.keys(columns) as K[];
  const top = sheet.rows.slice(0, 10).findIndex((cells) => needed.every((key) => cells.some((cell) => plain(cell) === columns[key])));
  if (top < 0) throw new BadWorkbook(`“${sheet.name}”表里找不到标题行。第一行要有：${needed.map((key) => columns[key]).join('、')}`);
  const at = new Map(keys.map((key) => [key, sheet.rows[top]!.findIndex((cell) => plain(cell) === columns[key])]));
  const rows: Row<K>[] = [];
  sheet.rows.forEach((cells, y) => {
    if (y <= top) return;
    const cell = (key: K) => (cells[at.get(key)!] ?? '').trim();
    if (keys.every((key) => !cell(key)) || cell(keys[0]!).startsWith(SAMPLE)) return;
    const dated = keys.find((key) => cell(key) && sheet.dates.has(`${y},${at.get(key)}`));
    if (dated) {
      errors.push({ sheet: sheet.name, row: y + 1, message: `“${columns[dated]}”被 Excel 当成日期了。把这一格的格式改成“文本”，再重新填一次` });
      return;
    }
    rows.push({ ...(Object.fromEntries(keys.map((key) => [key, cell(key)])) as Record<K, string>), row: y + 1 });
  });
  return rows;
}

/** 拆开几个名字。名字里本身可能有顿号，如“5、4、3、2加几”，所以先整段认 */
function splitNames(text: string, known: (name: string) => boolean): string[] {
  return text.split(/[\n;；]/).map((part) => part.trim()).filter(Boolean).flatMap((part) => {
    const pieces = part.split(/([、，,])/);
    const names: string[] = [];
    for (let from = 0; from < pieces.length;) {
      let to = pieces.length;
      while (to > from + 1 && !known(pieces.slice(from, to).join('').trim())) to -= 2;
      names.push(pieces.slice(from, to).join('').trim());
      from = to + 1;
    }
    return names.filter(Boolean);
  });
}

const lines = (text: string) => text.split(text.includes('\n') ? '\n' : /[;；]/).map((line) => tidyFractions(line.trim())).filter(Boolean);
const newCounts = (): Counts => ({ added: 0, updated: 0, same: 0 });

/**
 * graph 只有 subject 这一个学科的：名字只和这个学科的比，新加的知识点放在这个学科里。
 * family 是全部的，撤销时要知道原来的改动。
 */
export function planImport(
  sheets: Sheet[], { preset, family, graph, subject, newId }: { preset: readonly NodeDoc[]; family: Family; graph: Graph; subject: Subject; newId: () => string },
): ImportPlan {
  const find = (name: string) => sheets.find((sheet) => plain(sheet.name) === name) ?? sheets.find((sheet) => sheet.name.includes(name));
  const [nodeSheet, questionSheet] = [find(NODE_SHEET), find(QUESTION_SHEET)];
  if (!nodeSheet && !questionSheet) throw new BadWorkbook(`找不到“${NODE_SHEET}”或“${QUESTION_SHEET}”这两张表，请用模板填写`);
  const plan: ImportPlan = { nodes: newCounts(), questions: newCounts(), titles: { added: [], updated: [] }, errors: [], warnings: [], extra: [], changes: [], undo: [] };
  const { errors, warnings, changes, undo } = plan;

  // ---- 知识点 ----
  const byTitle = new Map([...graph.byId.values()].map((node) => [node.title, node.id]));
  const nodeRows = nodeSheet ? readRows(nodeSheet, NODE_COLUMNS, ['title', 'book'], errors) : [];
  const nodeError = (row: number, message: string) => void errors.push({ sheet: nodeSheet!.name, row, message });
  const nodeWarning = (row: number, message: string) => void warnings.push({ sheet: nodeSheet!.name, row, message });
  /** 名字到行号，包括有错的 */
  const seen = new Map<string, number>();
  const failed = new Set<string>();
  const taken: { id: string; row: Row<keyof typeof NODE_COLUMNS>; before: GraphNode | undefined; fields: NodePatch['fields'] }[] = [];
  let lastBook = '';
  for (const row of nodeRows) {
    const bad = (message: string) => {
      failed.add(row.title);
      nodeError(row.row, message);
    };
    if (!row.title) {
      nodeError(row.row, '没有写名字');
      continue;
    }
    const first = seen.get(row.title);
    if (first !== undefined) {
      nodeError(row.row, `“${row.title}”和第 ${first} 行重名`);
      continue;
    }
    seen.set(row.title, row.row);
    const before = graph.byId.get(byTitle.get(row.title) ?? '');
    const problem = before ? null : titleProblem(graph, row.title);
    if (problem) {
      bad(problem);
      continue;
    }
    // 新的知识点空着就和上一行一样（合并单元格也是这样）；已经有的空着就是不改
    const bookText = row.book || (before ? '' : lastBook);
    if (row.book) lastBook = row.book;
    const book = bookText ? readBook(bookText) : before?.book;
    if (!book) {
      bad(bookText ? `看不懂“${bookText}”是哪一册，写成“一年级上册”这样` : '没有写哪一册');
      continue;
    }
    const keyPoints = lines(row.keyPoints);
    const keywords = splitKeywords(tidyFractions(row.keywords));
    const { lesson, problem: badLesson } = readLesson(tidyFractions(row.lesson));
    if (badLesson) nodeWarning(row.row, `${badLesson}。讲解先不改`);
    // 文字没变的不算改；例句这些表里不写的照旧
    const { words, problem: badWords } = readWords(row.words, before?.words);
    const { sentences, problem: badSentences } = readSentences(row.sentences);
    if (badWords) nodeWarning(row.row, `${badWords}。单词先不改`);
    if (badSentences) nodeWarning(row.row, `${badSentences}。句子先不改`);
    let lab = row.lab === NO_LAB ? '' : row.lab ? findLabByTitle(row.lab) : undefined;
    // 以前的表格写的是整页，自带的已经配好了更准的操作台
    if (lab && !lab.includes('/') && before?.original) lab = before.lab;
    else if (row.lab && lab === undefined) nodeWarning(row.row, `没有叫“${row.lab}”的互动页面，“动手”先不改。名字在“互动页面”表里`);
    taken.push({
      id: before?.id ?? newId(), row, before,
      fields: {
        title: row.title,
        ...(!before && { subject }),
        book: before && bookOrder(before.book) === bookOrder(book) ? before.book : book,
        ...(row.summary && { summary: tidyFractions(row.summary) }),
        ...(row.example && { example: tidyFractions(row.example) }),
        ...(keyPoints.length && { keyPoints }),
        ...(lesson.length > 0 && !badLesson && { lesson }),
        ...(keywords.length && { keywords }),
        ...(row.telling && { telling: tidyFractions(row.telling) }),
        ...(lab !== undefined && { lab }),
        ...(words.length > 0 && !badWords && wordsText(words) !== wordsText(before?.words) && { words }),
        ...(sentences.length > 0 && !badSentences && sentencesText(sentences) !== sentencesText(before?.sentences) && { sentences }),
      },
    });
  }
  const idOf = new Map([...byTitle, ...taken.map(({ id, row }): [string, string] => [row.title, id])]);
  for (const { id, row, fields } of taken) {
    if (!row.requires) continue;
    const requires: string[] = [];
    for (const name of splitNames(row.requires, (one) => idOf.has(one))) {
      const need = idOf.get(name);
      if (need === undefined) nodeWarning(row.row, `“要先会的知识点”里的“${name}”找不到，先没有连上${failed.has(name) ? '：它那一行有错' : ''}`);
      else if (need !== id && !requires.includes(need)) requires.push(need);
    }
    fields.requires = requires;
  }

  // 文档里的先后就是学的先后；和现在的不一样时，这一册里文档写到的重新排
  let order = lastOrder(graph);
  const written = new Set(taken.map(({ id }) => id));
  for (const book of new Set(taken.map(({ fields }) => bookOrder(fields.book!)))) {
    const own = taken.filter(({ fields }) => bookOrder(fields.book!) === book);
    const ids = new Set(own.map(({ id }) => id));
    const now = [...graph.byId.values()].filter((node) => ids.has(node.id)).sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
    if (!same(now.map(({ id }) => id), own.map(({ id }) => id))) for (const { fields } of own) fields.order = order++;
    plan.extra.push(...graph.nodes.filter((node) => bookOrder(node.book) === book && !written.has(node.id)));
  }

  // 前置太晚、绕圈的，说出来并且不写进去
  const patchOf = new Map(family.patches.map((patch) => [patch.id, patch]));
  const merged = new Map(patchOf);
  for (const { id, fields } of taken) merged.set(id, { id, hidden: false, fields: { ...patchOf.get(id)?.fields, ...fields } });
  const known = new Set(graph.issues.map((issue) => JSON.stringify(issue)));
  const next = buildGraph(preset, [...merged.values()]);
  const titleOf = (id: string) => next.byId.get(id)?.title ?? id;
  // 别的学科本来就有的问题，和这次导入无关
  for (const issue of next.issues.filter(({ node, requires }) => written.has(node) || written.has(requires))) {
    if (known.has(JSON.stringify(issue))) continue;
    const own = taken.find(({ id }) => id === issue.node);
    const row = (own ?? taken.find(({ id }) => id === issue.requires))?.row.row ?? 1;
    const why = issue.kind === 'later' ? '比它还晚学' : '绕成了圈';
    nodeWarning(row, `「${titleOf(issue.node)}」要先会「${titleOf(issue.requires)}」，但${why}，这一条先不算`);
    if (own?.fields.requires) own.fields.requires = own.fields.requires.filter((id) => id !== issue.requires);
  }

  for (const { id, before, fields } of taken) {
    const changed: Record<string, Json> = {};
    const old: Record<string, Json> = {};
    for (const [key, value] of Object.entries(fields)) {
      const current = key === 'requires' ? before?.declaredRequires : before?.[key as keyof NodeDoc];
      // 没有“动手”和写了不用是一回事
      if (before && same(value, current ?? '')) continue;
      changed[key] = before?.original && same(value, before.original[key as keyof NodeDoc] ?? '') ? null : (value as unknown as Json);
      old[key] = (patchOf.get(id)?.fields[key as keyof NodePatch['fields']] as Json | undefined) ?? null;
    }
    if (before?.hidden) [changed['hidden'], old['hidden']] = [false, true];
    // 只是先后变了，不算“更新”
    const real = Object.keys(changed).some((key) => key !== 'order');
    const kind = before ? (real ? 'updated' : 'same') : 'added';
    plan.nodes[kind] += 1;
    if (kind !== 'same') plan.titles[kind].push(fields.title!);
    if (Object.keys(changed).length === 0) continue;
    changes.push({ type: 'node', id, kid: null, fields: changed });
    undo.push(before ? { type: 'node', id, kid: null, fields: old } : { type: 'node', id, kid: null, deleted: true });
  }

  // ---- 题目 ----
  const questionRows = questionSheet ? readRows(questionSheet, QUESTION_COLUMNS, ['node', 'prompt', 'answer'], errors) : [];
  const bad = (row: number, message: string) => void errors.push({ sheet: questionSheet!.name, row, message });
  /** way：写了孩子怎么答；没写的，已经有的题不改 */
  const ready: { node: string; row: number; own: OwnQuestion; way: boolean }[] = [];
  let lastNode = '';
  for (const row of questionRows) {
    const title = row.node || lastNode;
    lastNode = title;
    const node = idOf.get(title);
    if (!title) bad(row.row, '没有写是哪个知识点');
    else if (failed.has(title)) bad(row.row, `“${title}”在“${NODE_SHEET}”表里那一行有错，先改好它`);
    else if (node === undefined) bad(row.row, `找不到知识点“${title}”。名字要和“${NODE_SHEET}”表里写的完全一样`);
    else {
      const own: OwnQuestion = {
        prompt: tidyFractions(row.prompt),
        answer: tidyFractions(row.answer),
        wrong: [row.wrong1, row.wrong2, row.wrong3].filter(Boolean).map(tidyFractions),
        ...(row.hint && { hint: tidyFractions(row.hint) }),
        ...(row.vars && { vars: row.vars }),
        ...(row.way === WAYS.fill && { fill: true }),
      };
      const problem = row.way && !Object.values<string>(WAYS).includes(row.way) ? `“孩子怎么答”写“${WAYS.fill}”或“${WAYS.pick}”，空着就是选` : ownProblem(own);
      const twin = ready.find((one) => one.node === node && one.own.prompt === own.prompt && one.own.answer === own.answer && one.own.vars === own.vars);
      if (problem) bad(row.row, problem);
      else if (twin) bad(row.row, `和第 ${twin.row} 行是同一道题`);
      else ready.push({ node, row: row.row, own, way: row.way !== '' });
    }
  }
  const added = new Map<string, number>();
  for (const { node, own: written, way } of ready) {
    let own = written;
    const current = graph.byId.get(node)?.questions ?? [];
    const alike = (list: { prompt: string }[]) => list.filter(({ prompt }) => prompt === own.prompt);
    // 题目一样、答案也一样的是同一道；两边都只有一道是这个题目时，算改了答案
    const only = alike(current).length === 1 && alike(ready.filter((one) => one.node === node).map((one) => one.own)).length === 1;
    const before = current.find(({ prompt, answer }) => prompt === own.prompt && answer === own.answer) ?? (only ? (alike(current)[0] as QuestionDoc) : undefined);
    const fields = (question: OwnQuestion): Record<string, Json> => ({
      prompt: question.prompt, answer: question.answer, wrong: question.wrong, hint: question.hint ?? null, vars: question.vars ?? null, fill: question.fill ? true : null,
    });
    // 自带的题里已经有了的，不用再加；换成每次换数的，按原来的写法比
    const has = graph.byId.get(node)?.given.some(({ prompt, answer, was }) => [{ prompt, answer }, was].some((one) => one?.prompt === own.prompt && one.answer === own.answer)) || graph.byId.get(node)?.example.startsWith(`${own.prompt}\n答案：${own.answer}`);
    if (!before && has) {
      plan.questions.same += 1;
      continue;
    }
    if (before) {
      if (!way && before.fill && !ownProblem({ ...own, fill: true })) own = { ...own, fill: true };
      const changedAt = same(fields(own), fields(before));
      plan.questions[changedAt ? 'same' : 'updated'] += 1;
      if (changedAt) continue;
      changes.push({ type: 'question', id: before.id, kid: null, fields: fields(own) });
      undo.push({ type: 'question', id: before.id, kid: null, fields: fields(before) });
      continue;
    }
    plan.questions.added += 1;
    const place = added.get(node) ?? Math.max(-1, ...current.map((question) => question.order)) + 1;
    added.set(node, place + 1);
    const id = newId();
    changes.push({ type: 'question', id, kid: null, fields: { node, order: place, ...fields(own) } });
    undo.push({ type: 'question', id, kid: null, deleted: true });
  }
  return plan;
}

/** 导入时顺便把文档里没写到的藏起来 */
export const hideExtra = (plan: ImportPlan): Pick<ImportPlan, 'changes' | 'undo'> => ({
  changes: [...plan.changes, ...plan.extra.flatMap((node) => hideNode(node.id, true))],
  undo: [...plan.undo, ...plan.extra.flatMap((node) => hideNode(node.id, false))],
});

/** 这几册的名字 */
export const booksOf = (nodes: readonly GraphNode[]): string => [...new Set(nodes.map((node) => bookName(node.book)))].join('、');
