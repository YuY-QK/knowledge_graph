// 一颗星和别的星是什么关系。只从内容和家长的连线算出来，不另外存
import type { Graph, GraphNode } from './graph.ts';
import type { Link } from './family.ts';
import type { StarMapLayout } from './layout.ts';

/** before 要先会的，after 学会它就能学的，again 同一件事再学一次，mixed 容易弄混的，linked 没有先后、但有关系的（家长连的也算） */
export type RelatedKind = 'before' | 'after' | 'again' | 'mixed' | 'linked';

/** 做错时常常是把它和哪几个弄混了 */
const confused = (node: GraphNode): string[] =>
  node.quizzes.flatMap(({ mistakes }) => Object.values(mistakes ?? {}).flatMap(({ confusedWith }) => (confusedWith ? [confusedWith] : [])));

/** 和一颗星有关系的，每颗只算最要紧的那一种，按这个先后排 */
export function relatedTo(graph: Graph, { kin, again }: Pick<StarMapLayout, 'kin' | 'again'>, links: readonly Link[], id: string): Map<string, RelatedKind> {
  const found = new Map<string, RelatedKind>();
  const node = graph.byId.get(id);
  if (!node || node.hidden) return found;
  const add = (kind: RelatedKind, ids: readonly string[]) => {
    for (const other of ids) if (other !== id && !found.has(other) && graph.byId.get(other)?.hidden === false) found.set(other, kind);
  };
  const ends = (all: readonly { from: string; to: string }[]) => all.flatMap(({ from, to }) => (from === id ? [to] : to === id ? [from] : []));
  add('before', node.requires);
  add('after', graph.nodes.filter((other) => other.requires.includes(id)).map((other) => other.id));
  add('again', ends(again));
  add('mixed', [...confused(node), ...graph.nodes.filter((other) => confused(other).includes(id)).map((other) => other.id), ...ends(links.filter(({ kind }) => kind === 'similar'))]);
  add('linked', [...ends(links), ...ends(kin)]);
  return found;
}
