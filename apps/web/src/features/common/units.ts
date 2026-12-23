import type { GraphNode } from '@kg/core';

/** 写明第几单元的按号排，“综合与实践”这类没有号的跟在后面，没写单元的（自己加的）放在最后 */
const place = (unit: string): number => (unit === '' ? Infinity : Number(/^第\s*(\d+)\s*单元/.exec(unit)?.[1] ?? 999));

/** 同一册的知识点按课本单元分开，单元里先后不变 */
export function byUnit(nodes: readonly GraphNode[]): [unit: string, nodes: GraphNode[]][] {
  const units = new Map<string, GraphNode[]>();
  for (const node of nodes) units.set(node.book.unit ?? '', [...(units.get(node.book.unit ?? '') ?? []), node]);
  return [...units].sort(([a], [b]) => (place(a) === place(b) ? 0 : place(a) - place(b)));
}
