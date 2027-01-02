// 学科：数学、科学、英语、语文各是一张图。页面一次只看一个学科，存数据时看全部
import type { Subject } from './content.ts';
import type { Family } from './family.ts';
import type { Graph } from './graph.ts';

export const SUBJECTS: readonly { id: Subject; name: string }[] = [
  { id: 'math', name: '数学' },
  { id: 'science', name: '科学' },
  { id: 'english', name: '英语' },
  { id: 'chinese', name: '语文' },
];

export const isSubject = (value: unknown): value is Subject => SUBJECTS.some(({ id }) => id === value);

export const subjectName = (subject: Subject): string => SUBJECTS.find(({ id }) => id === subject)!.name;

/** 没写学科的是数学 */
export const subjectOf = (node: { subject?: Subject | undefined }): Subject => node.subject ?? 'math';

/** 只留一个学科的知识点。藏起来的也留着，家长要能放回来 */
export function subjectGraph(graph: Graph, subject: Subject): Graph {
  const byId = new Map([...graph.byId].filter(([, node]) => subjectOf(node) === subject));
  return {
    nodes: graph.nodes.filter((node) => byId.has(node.id)),
    byId,
    issues: graph.issues.filter((issue) => byId.has(issue.node)),
    idOf: graph.idOf,
  };
}

/**
 * 只留一个学科的学习记录、任务、错题、讲解、摸底、预习、补充和连线。
 * 知识点已经不在了的，不知道是哪一科，算数学：加学科以前的都是数学的。
 */
export function subjectFamily(family: Family, graph: Graph, subject: Subject): Family {
  const ours = (node: string) => {
    const found = graph.byId.get(node);
    return (found ? subjectOf(found) : 'math') === subject;
  };
  const keep = <T extends { node: string }>(all: readonly T[]): T[] => all.filter((one) => ours(one.node));
  return {
    ...family,
    events: keep(family.events),
    tasks: keep(family.tasks),
    mistakes: keep(family.mistakes),
    explanations: keep(family.explanations),
    preps: keep(family.preps),
    notes: keep(family.notes),
    questions: keep(family.questions),
    placements: family.placements.filter((one) => one.subject === subject),
    routes: family.routes.filter((one) => one.subject === subject),
    links: family.links.filter((link) => ours(link.from) && ours(link.to)),
  };
}
