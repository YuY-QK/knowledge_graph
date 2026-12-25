import {
  assignTasks, cancelTask, deleteMistake, fixMistake, markCause, markLearned, recordMistake, removeLink, removeNote, saveKid, saveLink, saveNote, saveRule,
  type Kid, type Link, type LinkInput, type MistakeCause, type MistakeSource, type Rules, type TaskKind,
} from '@kg/core';
import { act, familyState } from './store.ts';

/** 新建或修改孩子，返回编号 */
export const storeKid = async (input: { id?: string; name: string; grade: number }): Promise<string> =>
  (await act((ctx, family) => saveKid(ctx, family, input))).id;

type TaskInput = { kid: string; node: string; kind: TaskKind };
/** 一次存好：要么都布置上，要么一个都没有 */
export const assign = (...tasks: TaskInput[]) => act((ctx, family) => assignTasks(ctx, family, tasks));
export const cancel = (task: TaskInput) => act((_, family) => cancelTask(family, task));

export const storeMistake = (mistake: { kid: string; node: string; source: Exclude<MistakeSource, 'quiz'>; text: string; cause: MistakeCause | null }) =>
  act((ctx) => recordMistake(ctx, mistake));
export const markFixed = (id: string) => act((ctx, family) => fixMistake(ctx, family, id));
export const storeCause = (id: string, cause: MistakeCause | null) => act((_, family) => markCause(family, id, cause));
export const removeMistake = (id: string) => act((_, family) => deleteMistake(family, id));

/** marks 是知识点编号到“学过没有”，只传有变化的 */
export function storeLearned(kid: Pick<Kid, 'id' | 'grade'>, marks: ReadonlyMap<string, boolean>) {
  const state = familyState();
  if (state.status !== 'ready') throw new Error('数据还没有准备好');
  const { graph } = state;
  return act((ctx) =>
    markLearned(ctx, kid, [...marks].map(([node, learned]) => ({ node, learned, nodeGrade: graph.byId.get(node)!.book.grade }))),
  );
}

export const storeRule = <K extends keyof Rules>(id: K, value: Rules[K]) => act(() => saveRule(id, value));

export const connect = (link: LinkInput) => act((ctx, family, graph) => saveLink(ctx, graph, family, link));
export const disconnect = (link: Link) => act(() => removeLink(link));
export const addNote = (node: string, text: string) => act((ctx) => saveNote(ctx, node, text));
export const dropNote = (id: string) => act(() => removeNote(id));
