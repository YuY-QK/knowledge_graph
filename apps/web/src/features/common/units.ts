import type { GraphNode } from '@kg/core';

/** 同一册的知识点按课本单元分开，先后不变；没写单元的（自己加的）放在最后 */
export function byUnit(nodes: readonly GraphNode[]): [unit: string, nodes: GraphNode[]][] {
  const units = new Map<string, GraphNode[]>();
  for (const node of nodes) units.set(node.book.unit ?? '', [...(units.get(node.book.unit ?? '') ?? []), node]);
  const rest = units.get('');
  units.delete('');
  return [...units, ...(rest ? [['', rest] as [string, GraphNode[]]] : [])];
}
