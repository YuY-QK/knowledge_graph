import {
  deleteNode, hideNode, ownTemplate, removeQuestion, removeTemplate, restoreNode, same, saveNode, saveQuestion, saveQuizzes, saveTemplate, useGiven,
  type Json, type NodeInput, type OwnQuestion, type QuizSpec, type TemplateInput,
} from '@kg/core';
import { findTemplate } from '@kg/templates';
import { act, viewingSubject } from '../family/store.ts';

/** 新建或修改知识点，返回编号。新建的放在页面上正在看的学科里 */
export const storeNode = async (input: { id?: string; doc: NodeInput }): Promise<string> => {
  const doc = input.id === undefined ? { ...input.doc, subject: viewingSubject() } : input.doc;
  return (await act((ctx, _, graph) => saveNode(ctx, graph, { ...input, doc }))).id;
};

export const setHidden = (id: string, hidden: boolean) => act(() => hideNode(id, hidden));
export const restoreOriginal = (id: string) => act((_, __, graph) => restoreNode(id, graph.byId.get(id)!.twinOf));
export const useGivenQuestion = (node: string, id: string, use: boolean) => act((_, __, graph) => useGiven(graph.byId.get(node)!, id, use));
export const dropNode = (id: string) => act((_, family, graph) => deleteNode(graph, family, id));

export const storeQuestion = (node: string, question: OwnQuestion & { id?: string }) =>
  act((ctx, _, graph) => saveQuestion(ctx, graph.byId.get(node)!, question));
export const dropQuestion = (id: string) => act(() => removeQuestion(id));

export const storeQuizzes = (node: string, quizzes: QuizSpec[]) => act((_, __, graph) => saveQuizzes(graph.byId.get(node)!, quizzes));

export type { TemplateInput };

/** 新建或修改模板，返回编号。node：同时用到这个知识点上 */
export const storeTemplate = async (input: TemplateInput & { id?: string }, node?: string): Promise<string> =>
  (await act((ctx, family, graph) => {
    const saved = saveTemplate(ctx, family, input);
    const user = node === undefined ? undefined : graph.byId.get(node);
    return user ? { ...saved, changes: [...saved.changes, ...saveQuizzes(user, [...user.quizzes, { template: ownTemplate(saved.id), params: {} }])] } : saved;
  })).id;
export const dropTemplate = (id: string) => act((_, __, graph) => removeTemplate(graph, id));

/** 自己做的模板只记和模板不一样的：以后改了模板，没单独改过的跟着变 */
export function quizOf(template: string, params: Record<string, Json>, own: Parameters<typeof findTemplate>[1]): QuizSpec {
  const found = findTemplate(template, own);
  if (!found.ok || !own.some(({ id }) => ownTemplate(id) === template)) return { template, params };
  return { template, params: Object.fromEntries(Object.entries(params).filter(([key, value]) => !same(value, found.template.params.find((spec) => spec.key === key)?.default))) };
}

/** 把一个模板加到几个知识点上，已有的题目不动 */
export const addQuiz = (nodes: readonly string[], quiz: QuizSpec) =>
  act((_, __, graph) => nodes.flatMap((id) => saveQuizzes(graph.byId.get(id)!, [...graph.byId.get(id)!.quizzes, quiz])));
