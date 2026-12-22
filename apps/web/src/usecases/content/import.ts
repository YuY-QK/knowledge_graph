import type { Change } from '@kg/core';
import { saveFile } from '../files.ts';
import { act, familyState, localDay, PRESET } from '../family/store.ts';
import { hideExtra, planImport, type ImportPlan } from './plan.ts';
import { blankTemplate, exportContent } from './template.ts';
import { BadWorkbook, readWorkbook, type Sheet } from './xlsx.ts';

export { BadWorkbook, type ImportPlan, type Sheet };

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** 超过这么大的不会是填好的模板 */
const MAX_BYTES = 20 * 1024 * 1024;

export async function readSheets(file: File): Promise<Sheet[]> {
  if (file.size > MAX_BYTES) throw new BadWorkbook('文件太大了，请用模板填写，不要放图片');
  return readWorkbook(new Uint8Array(await file.arrayBuffer()));
}

/** 只算不存，给家长先看 */
export function previewImport(sheets: Sheet[]): ImportPlan {
  const state = familyState();
  if (state.status !== 'ready') throw new Error('数据还没有准备好');
  let n = 0;
  return planImport(sheets, { preset: PRESET, family: state.family, graph: state.graph, newId: () => `new-${n++}` });
}

export interface LastImport {
  nodes: number;
  questions: number;
  undo: Change[];
}
/** 最近一次导入，关掉应用前都可以撤销 */
let last: LastImport | null = null;
export const lastImport = (): LastImport | null => last;

/** hide：把那几册里文档没写到的藏起来 */
export async function runImport(sheets: Sheet[], hide: boolean): Promise<ImportPlan> {
  const done = await act((ctx, family, graph) => {
    const plan = planImport(sheets, { preset: PRESET, family, graph, newId: ctx.newId });
    return hide ? { ...plan, ...hideExtra(plan) } : plan;
  });
  last = { nodes: done.nodes.added + done.nodes.updated, questions: done.questions.added + done.questions.updated, undo: done.undo };
  return done;
}

export async function undoImport(): Promise<void> {
  if (!last) return;
  const { undo } = last;
  await act(() => undo);
  last = null;
}

export const saveTemplate = () => saveFile('知识星图-录入模板.xlsx', blankTemplate(), XLSX);

export function saveContent() {
  const state = familyState();
  if (state.status !== 'ready') throw new Error('数据还没有准备好');
  return saveFile(`知识星图-内容-${localDay(Date.now())}.xlsx`, exportContent(state.graph), XLSX);
}
