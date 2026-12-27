// 家长改内容：知识点、自己出的题、连线、补充
import type { ActionContext } from './actions.ts';
import type { Change } from './changes.ts';
import { ownTemplate, type NodeDoc, type OwnQuestion, type QuizSpec, type TemplateInput } from './content.ts';
import type { Family, Link, LinkKind } from './family.ts';
import { bookOrder, FILLED, requireProblem, type Graph, type GraphNode } from './graph.ts';
import type { Json } from './records.ts';
import { subjectGraph, subjectOf } from './subject.ts';

export const MAX_TITLE = 16;

/** 家长能改的字段。不写 lab、lesson、keywords、telling、words、sentences 就是不动它，空的表示不用（关键词和参考讲解会自动来）；不写 subject 就是数学，改的时候不动它 */
export type NodeInput = Pick<NodeDoc, 'title' | 'book' | 'requires' | 'summary' | 'example' | 'keyPoints' | 'quizzes' | 'lab' | 'subject' | 'lesson' | 'keywords' | 'telling' | 'words' | 'sentences'>;
const FIELDS = ['title', 'book', 'requires', 'summary', 'example', 'keyPoints', 'quizzes', 'lab', 'subject', 'lesson', 'keywords', 'telling', 'words', 'sentences'] as const;
/** 可以没有的几项，空着是什么样 */
const BLANK: Partial<Record<(typeof FIELDS)[number], Json>> = { lab: '', lesson: [], keywords: [], telling: '', words: [], sentences: [] };

export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** 名字不能用时说明原因。except 是正在改的那个知识点 */
export function titleProblem(graph: Graph, title: string, except?: string): string | null {
  const name = title.trim();
  if (!name) return '先写个名字吧';
  if ([...name].length > MAX_TITLE) return `名字最多 ${MAX_TITLE} 个字`;
  const taken = [...graph.byId.values()].find((node) => node.id !== except && node.title === name);
  return taken ? `已经有叫这个名字的了${taken.hidden ? '（藏起来的）' : ''}，换一个吧` : null;
}

/** 前置和册别不合理时说明原因，说清楚是哪一个 */
export function placeProblem(graph: Graph, id: string | undefined, input: Pick<NodeInput, 'book' | 'requires' | 'subject'>): string | null {
  const titleOf = (one: string) => graph.byId.get(one)?.title ?? one;
  for (const need of input.requires) {
    const problem = requireProblem(graph, { id: id ?? '', book: input.book, ...(input.subject && { subject: input.subject }) }, need);
    if (problem === 'missing') return '有一个前置已经不在了，请去掉它';
    if (problem === 'subject') return `「${titleOf(need)}」是别的学科的，不能当前置`;
    if (problem === 'later') return `「${titleOf(need)}」比它还晚学，不能放在它前面`;
    if (problem === 'cycle') return `「${titleOf(need)}」本身就要先会它，不能反过来`;
  }
  const after = graph.nodes.find((node) => id !== undefined && node.requires.includes(id) && bookOrder(node.book) < bookOrder(input.book));
  return after ? `「${after.title}」要先会它，它不能放得比那个更晚` : null;
}

/** 接在最后面的先后 */
export const lastOrder = (graph: Graph): number => Math.max(-1, ...[...graph.byId.values()].map((node) => node.order ?? -1)) + 1;

/** 认出是自带的知识点，改它的时候记下是哪一个（改了名字也认得出），并把正在用的内容定下来 */
const claimed = (node: GraphNode | undefined): Record<string, Json> =>
  node?.twinOf
    ? { of: node.twinOf, ...Object.fromEntries(FILLED.map((key) => [key, same(key === 'requires' ? node.declaredRequires : node[key], node.original?.[key]) ? null : ((key === 'requires' ? node.declaredRequires : node[key]) as unknown as Json)])) }
    : {};

/** 新建或修改知识点：只存真正改过的字段，和预置一样的不存 */
export function saveNode({ newId }: ActionContext, graph: Graph, input: { id?: string; doc: NodeInput }): { id: string; changes: Change[] } {
  const doc: NodeInput = {
    ...input.doc,
    title: input.doc.title.trim(),
    summary: input.doc.summary.trim(),
    example: input.doc.example.trim(),
    keyPoints: input.doc.keyPoints.map((point) => point.trim()).filter(Boolean),
    ...(input.doc.telling !== undefined && { telling: input.doc.telling.trim() }),
  };
  const before = input.id === undefined ? undefined : graph.byId.get(input.id);
  // 名字只要在同一个学科里不重复；改的时候学科不变
  if (before) delete doc.subject;
  const subject = subjectOf(before ?? doc);
  const problem = titleProblem(subjectGraph(graph, subject), doc.title, input.id) ?? placeProblem(graph, input.id, { ...doc, subject });
  if (problem) throw new Error(problem);
  const id = input.id ?? newId();
  const fields: Record<string, Json> = before ? {} : { order: lastOrder(graph) };
  for (const key of FIELDS) {
    const value = doc[key];
    const old = key === 'requires' ? before?.declaredRequires : (before?.[key] ?? BLANK[key]);
    if (value === undefined || same(value, old)) continue;
    if (key === 'book' && before && bookOrder(doc.book) === bookOrder(before.book)) continue;
    fields[key] = before?.original && same(value, before.original[key] ?? BLANK[key]) ? null : (value as unknown as Json);
  }
  return { id, changes: Object.keys(fields).length ? [{ type: 'node', id, kid: null, fields: { ...claimed(before), ...fields } }] : [] };
}

/** 只换自动题型，别的不动 */
export const saveQuizzes = (node: GraphNode, quizzes: QuizSpec[]): Change[] => [
  { type: 'node', id: node.id, kid: null, fields: { ...claimed(node), quizzes: node.original && same(quizzes, node.original.quizzes) ? null : (quizzes as unknown as Json) } },
];

/** 藏起来以后，要先会它的那些会自动接到上一层；放回来就恢复 */
export const hideNode = (id: string, hidden: boolean): Change[] => [{ type: 'node', id, kid: null, fields: { hidden } }];

/** 改回预置的原文。不能用删除：删掉的记录以后就再也改不了了 */
export const restoreNode = (id: string, twinOf: string | null = null): Change[] => [
  { type: 'node', id, kid: null, fields: { ...Object.fromEntries([...FIELDS, 'visual', 'order', 'dropped'].map((key) => [key, null])), hidden: false, of: twinOf } },
];

/** 用不用一道自带的题 */
export function useGiven(node: GraphNode, id: string, use: boolean): Change[] {
  const dropped = (node.dropped ?? []).filter((one) => one !== id);
  return [{ type: 'node', id: node.id, kid: null, fields: { dropped: use ? (dropped.length ? dropped : null) : [...dropped, id] } }];
}

/** 删掉自己新建的知识点，连同它的题、连线和补充；要先会它的，接到它的前置上 */
export function deleteNode(graph: Graph, family: Family, id: string): Change[] {
  const node = graph.byId.get(id);
  if (!node?.custom) throw new Error('预置的知识点只能藏起来');
  const gone = (type: string, one: string): Change => ({ type, id: one, kid: null, deleted: true });
  const relinked = [...graph.byId.values()]
    .filter((other) => other.declaredRequires.includes(id))
    .map((other): Change => {
      const requires = [...new Set(other.declaredRequires.flatMap((one) => (one === id ? node.declaredRequires : [one])))];
      return { type: 'node', id: other.id, kid: null, fields: { requires: requires.filter((one) => one !== other.id) } };
    });
  return [
    ...relinked,
    ...node.questions.map((question) => gone('question', question.id)),
    ...family.links.filter((link) => link.from === id || link.to === id).map((link) => gone('link', link.id)),
    ...family.notes.filter((note) => note.node === id).map((note) => gone('note', note.id)),
    gone('node', id),
  ];
}

/** 题目写得对不对，由调用的地方先用 ownProblem 检查 */
export function saveQuestion({ newId }: ActionContext, node: GraphNode, input: OwnQuestion & { id?: string }): Change[] {
  const { id, prompt, answer, wrong, hint, vars, fill } = input;
  const fields: Record<string, Json> = {
    node: node.id, prompt: prompt.trim(), answer: answer.trim(), wrong: wrong.map((value) => value.trim()),
    hint: hint?.trim() || null, vars: vars?.trim() || null, fill: fill === true,
  };
  if (id === undefined) fields['order'] = Math.max(-1, ...node.questions.map((question) => question.order)) + 1;
  return [{ type: 'question', id: id ?? newId(), kid: null, fields }];
}

export const removeQuestion = (id: string): Change[] => [{ type: 'question', id, kid: null, deleted: true }];

/** 模板名字不能用时说明原因。except 是正在改的那个 */
export function templateNameProblem(family: Family, name: string, except?: string): string | null {
  const text = name.trim();
  if (!text) return '给模板起个名字吧';
  if ([...text].length > MAX_TITLE) return `名字最多 ${MAX_TITLE} 个字`;
  return family.templates.some((one) => one.id !== except && one.name === text) ? '已经有叫这个名字的模板了，换一个吧' : null;
}

/** 新建或修改模板。能不能出题，由调用的地方先用 templateProblem 检查 */
export function saveTemplate({ newId }: ActionContext, family: Family, input: TemplateInput & { id?: string }): { id: string; changes: Change[] } {
  const problem = templateNameProblem(family, input.name, input.id);
  if (problem) throw new Error(problem);
  const id = input.id ?? newId();
  const fields: Record<string, Json> = {
    name: input.name.trim(), body: input.body as unknown as Json, summary: input.card.summary.trim(), keyPoints: input.card.keyPoints,
  };
  if (input.id === undefined) fields['order'] = Math.max(-1, ...family.templates.map((one) => one.order)) + 1;
  return { id, changes: [{ type: 'template', id, kid: null, fields }] };
}

/** 用到这个模板的知识点，藏起来的也算 */
export const templateUsers = (graph: Graph, id: string): GraphNode[] =>
  [...graph.byId.values()].filter((node) => node.quizzes.some((quiz) => quiz.template === ownTemplate(id)));

/** 删掉模板，用到它的知识点不再出它的题 */
export const removeTemplate = (graph: Graph, id: string): Change[] => [
  ...templateUsers(graph, id).flatMap((node) => saveQuizzes(node, node.quizzes.filter((quiz) => quiz.template !== ownTemplate(id)))),
  { type: 'template', id, kid: null, deleted: true },
];

/** before：from 要先会，才能学 to。其余几种只是标出关系，不影响找根源 */
export type LinkInput = { from: string; to: string; kind: LinkKind | 'before'; text: string };

/** 不能连时说明原因 */
export function linkProblem(graph: Graph, family: Family, { from, to, kind }: Omit<LinkInput, 'text'>): string | null {
  const [a, b] = [graph.byId.get(from), graph.byId.get(to)];
  if (!a || !b) return '有一个知识点已经不在了';
  if (from === to) return '不能和自己连';
  if (kind === 'before') {
    if (b.declaredRequires.includes(from)) return `「${b.title}」已经把它当前置了`;
    return placeProblem(graph, to, { book: b.book, requires: [from] });
  }
  const linked = family.links.some((link) => (link.from === from && link.to === to) || (link.from === to && link.to === from));
  return linked ? '这两个已经连过了，先断开再重新连' : null;
}

export function saveLink({ newId }: ActionContext, graph: Graph, family: Family, input: LinkInput): Change[] {
  const problem = linkProblem(graph, family, input);
  if (problem) throw new Error(problem);
  const { from, to, kind, text } = input;
  if (kind === 'before') {
    return [{ type: 'node', id: to, kid: null, fields: { requires: [...graph.byId.get(to)!.declaredRequires, from] } }];
  }
  return [{ type: 'link', id: newId(), kid: null, fields: { from, to, kind, text: text.trim() } }];
}

export const removeLink = ({ id }: Link): Change[] => [{ type: 'link', id, kid: null, deleted: true }];

export function saveNote({ now, newId }: ActionContext, node: string, text: string): Change[] {
  if (!text.trim()) throw new Error('先写点什么吧');
  return [{ type: 'note', id: newId(), kid: null, fields: { node, text: text.trim(), at: now } }];
}

export const removeNote = (id: string): Change[] => [{ type: 'note', id, kid: null, deleted: true }];
