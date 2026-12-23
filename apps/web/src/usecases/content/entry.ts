// 在页面里填表一次加很多个：和导入文档走同一套检查，也能撤销
import { bookName, titleProblem, type Book } from '@kg/core';
import { familyState } from '../family/store.ts';
import { previewImport, runImport } from './import.ts';
import type { ImportPlan } from './plan.ts';
import { NODE_COLUMNS, NODE_SHEET, QUESTION_COLUMNS, QUESTION_SHEET } from './template.ts';
import type { Sheet } from './xlsx.ts';

export type NodeRow = Record<'title' | 'requires' | 'summary', string>;
export type QuestionRow = Record<'prompt' | 'answer' | 'wrong1' | 'wrong2' | 'wrong3' | 'hint', string>;

export interface Entry {
  sheets: Sheet[];
  plan: ImportPlan;
  /** 第几行（从 0 数）哪里不对，这几行不会存 */
  errors: Map<number, string[]>;
  /** 会存，但有要留意的地方 */
  warnings: Map<number, string[]>;
}

const empty = (row: Record<string, string>) => Object.values(row).every((text) => !text.trim());

function check(name: string, columns: Record<string, string>, rows: (Record<string, string> | null)[]): Entry {
  const keys = Object.keys(columns);
  const sheets = [{ name, rows: [Object.values(columns), ...rows.map((row) => (row ? keys.map((key) => row[key] ?? '') : []))], dates: new Set<string>() }];
  const plan = previewImport(sheets);
  // 表里第 1 行是标题，行号从 1 开始
  const byRow = (list: ImportPlan['errors']) => {
    const found = new Map<number, string[]>();
    for (const { row, message } of list) found.set(row - 2, [...(found.get(row - 2) ?? []), message]);
    return found;
  };
  return { sheets, plan, errors: byRow(plan.errors), warnings: byRow(plan.warnings) };
}

/** chain：每一个都要先会上一个 */
export function checkNodes(book: Book, rows: readonly NodeRow[], chain: boolean): Entry {
  const state = familyState();
  if (state.status !== 'ready') throw new Error('数据还没有准备好');
  const { graph } = state;
  const old = new Map<number, string>();
  let last = '';
  const filled = rows.map((row, i) => {
    if (empty(row)) return null;
    const title = row.title.trim();
    // 这里只加新的，和已有的重名多半是填错了
    const taken = title && [...graph.byId.values()].some((node) => node.title === title) ? titleProblem(graph, title) : null;
    if (taken) old.set(i, taken);
    const requires = row.requires.trim() || (chain ? last : '');
    if (title) last = title;
    return taken ? null : { ...row, book: bookName(book), requires };
  });
  const entry = check(NODE_SHEET, NODE_COLUMNS, filled);
  for (const [i, message] of old) entry.errors.set(i, [message]);
  return entry;
}

export const checkQuestions = (node: string, rows: readonly QuestionRow[]): Entry =>
  check(QUESTION_SHEET, QUESTION_COLUMNS, rows.map((row) => (empty(row) ? null : { ...row, node })));

export const storeEntry = (entry: Entry) => runImport(entry.sheets, false);
