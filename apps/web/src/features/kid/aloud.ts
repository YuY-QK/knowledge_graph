import { readExample, type GraphNode } from '@kg/core';

/** “听一听”读的：名字、状态和讲解 */
export const lessonAloud = (node: GraphNode, status: string): string =>
  [
    node.title, status, node.summary,
    ...(node.words ?? []).map(({ en, zh }) => `${en}，${zh}`),
    node.recite?.lines.map(({ text }) => text).join(''),
    ...(node.chars ?? []).map(({ word }) => word),
    ...(node.phrases ?? []).map(({ text, means }) => `${text}，${means}`),
    ...(node.lesson ?? []).map(({ title, text }) => `${title}：${text}`),
    node.example && `例题：${readExample(node.example).question}`,
    ...node.keyPoints,
  ].filter(Boolean).join('。');
