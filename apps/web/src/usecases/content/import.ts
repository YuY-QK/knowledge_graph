import { subjectGraph, subjectName, type Change } from '@kg/core';
import { getMeta, setMeta } from '../../data/family/db.ts';
import { saveFile } from '../files.ts';
import { act, familyState, localDay, PRESET, scoped, viewingSubject } from '../family/store.ts';
import { hideExtra, planImport, type ImportPlan } from './plan.ts';
import { blankTemplate, exportContent } from './template.ts';
import { planUndo, type Amount } from './undo.ts';
import { BadWorkbook, readWorkbook, type Sheet } from './xlsx.ts';

export { BadWorkbook, type ImportPlan, type Sheet };

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** 超过这么大的不会是填好的模板 */
const MAX_BYTES = 20 * 1024 * 1024;

export async function readSheets(file: File): Promise<Sheet[]> {
  if (file.size > MAX_BYTES) throw new BadWorkbook('文件太大了，请用模板填写，不要放图片');
  return readWorkbook(new Uint8Array(await file.arrayBuffer()));
}

/** 只算不存，给家长先看。导入到页面上正在看的学科 */
export function previewImport(sheets: Sheet[]): ImportPlan {
  const state = familyState();
  if (state.status !== 'ready') throw new Error('数据还没有准备好');
  let n = 0;
  const subject = viewingSubject();
  return planImport(sheets, { preset: PRESET, family: state.family, graph: scoped(subject).graph, subject, newId: () => `new-${n++}` });
}

export interface LastImport extends Amount {
  at: number;
  undo: Change[];
}
const KEY = 'lastImport';
let last: LastImport | null = null;
/** 打开应用以后刚做的那次 */
export const lastImport = (): LastImport | null => last;
/** 最近一次，重新打开应用也找得回来 */
export const savedImport = async (): Promise<LastImport | null> => last ?? (await getMeta<LastImport | null>(KEY)) ?? null;

/** hide：把那几册里文档没写到的藏起来 */
export async function runImport(sheets: Sheet[], hide: boolean): Promise<ImportPlan> {
  let at = 0;
  const subject = viewingSubject();
  const done = await act((ctx, family, graph) => {
    at = ctx.now;
    const plan = planImport(sheets, { preset: PRESET, family, graph: subjectGraph(graph, subject), subject, newId: ctx.newId });
    return hide ? { ...plan, ...hideExtra(plan) } : plan;
  });
  last = { at, nodes: done.nodes.added + done.nodes.updated, questions: done.questions.added + done.questions.updated, undo: done.undo };
  // 内容已经存好了。这一步失败只是重新打开后不能撤销，不算导入失败
  await setMeta(KEY, last).catch(() => {});
  return done;
}

/** 撤销最近一次，返回留着没动的有多少 */
export async function undoImport(): Promise<Amount> {
  const found = await savedImport();
  if (!found) return { nodes: 0, questions: 0 };
  const { kept } = await act((_ctx, _family, _graph, records) => planUndo(found.undo, found.at, records));
  last = null;
  await setMeta(KEY, null).catch(() => {});
  return kept;
}

export const saveTemplate = () => saveFile('知识星图-录入模板.xlsx', blankTemplate(), XLSX);

/** 导出页面上正在看的学科 */
export function saveContent() {
  const subject = viewingSubject();
  return saveFile(`知识星图-${subjectName(subject)}-${localDay(Date.now())}.xlsx`, exportContent(scoped(subject).graph), XLSX);
}
