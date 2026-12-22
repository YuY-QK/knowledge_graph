import {
  deleteNode, hideNode, removeQuestion, restoreNode, saveNode, saveQuestion, saveQuizzes,
  type NodeInput, type OwnQuestion, type QuizSpec,
} from '@kg/core';
import { act } from '../family/store.ts';

/** 新建或修改知识点，返回编号 */
export const storeNode = async (input: { id?: string; doc: NodeInput }): Promise<string> =>
  (await act((ctx, _, graph) => saveNode(ctx, graph, input))).id;

export const setHidden = (id: string, hidden: boolean) => act(() => hideNode(id, hidden));
export const restoreOriginal = (id: string) => act(() => restoreNode(id));
export const dropNode = (id: string) => act((_, family, graph) => deleteNode(graph, family, id));

export const storeQuestion = (node: string, question: OwnQuestion & { id?: string }) =>
  act((ctx, _, graph) => saveQuestion(ctx, graph.byId.get(node)!, question));
export const dropQuestion = (id: string) => act(() => removeQuestion(id));

export const storeQuizzes = (node: string, quizzes: QuizSpec[]) => act((_, __, graph) => saveQuizzes(graph.byId.get(node)!, quizzes));
