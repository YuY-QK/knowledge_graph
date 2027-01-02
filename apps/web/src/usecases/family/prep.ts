// 预习：布置、孩子预习、上完课。规则在 core 的 prep.ts
import {
  afterClass, assignPreps, assignTasks, bookList, cancelPrep, checkPrep, currentBook, finishPrep, nextStar, openPreps, todayPrep,
  type BookProgress, type Family, type Graph, type GraphNode, type Kid, type KidView, type Prep, type PrepCheck, type Question, type TaskKind,
} from '@kg/core';
import { keepDraft, loadDraft } from './explain.ts';
import { canAsk } from './placement.ts';
import { createQuiz, hasQuiz } from './quiz.ts';
import { act, isToday, kidView } from './store.ts';

/** 预习时试做几道 */
const TRY = 2;

export const prepsOf = (kid: Kid, family: Family, graph: Graph): Prep[] => openPreps(family, graph, kid.id, kidView(kid).star);

/** 今天的路线里预习哪一个 */
export const prepToday = (kid: Kid, family: Family, graph: Graph): Prep | undefined => todayPrep(prepsOf(kid, family, graph), isToday);

export const checkBefore = (kid: Kid, graph: Graph, nodes: readonly string[], planned: readonly string[] = []): PrepCheck => checkPrep(graph, kidView(kid), nodes, planned);

/** 有预习时，新的跟着上课走：还没学的不再自动往前推荐，只推荐学过、等着点亮的 */
export function nextToLearn(book: BookProgress, view: Pick<KidView, 'star'>, preps: readonly Prep[]): GraphNode | undefined {
  const next = nextStar(book, view);
  return next && preps.length > 0 && view.star(next.id).state === 'unlearned' ? undefined : next;
}

/** 还有没学过的知识点的那几册，和一开始看哪一册：正在学的；它都学过了，就是后面一册 */
export function prepBooks(kid: Kid, graph: Graph): { books: BookProgress[]; first: BookProgress | undefined } {
  const view = kidView(kid);
  const all = bookList(graph, view);
  const books = all.filter(({ nodes }) => nodes.some(({ id }) => view.star(id).state === 'unlearned'));
  const { order } = currentBook(all, graph, kid.grade);
  return { books, first: books.find((book) => book.order >= order) ?? books.at(-1) };
}

const kindFor = (node: GraphNode): TaskKind => (hasQuiz(node) ? 'quiz' : 'explain');

/** 布置预习，连同要先补的一起存 */
export const storePreps = (kid: string, nodes: readonly string[], mend: readonly GraphNode[]) =>
  act((ctx, family) => [...assignPreps(ctx, family, kid, nodes), ...assignTasks(ctx, family, mend.map((node) => ({ kid, node: node.id, kind: kindFor(node) })))]);
export const removePrep = (kid: string, node: string) => act((_, family) => cancelPrep(family, { kid, node }));
export const storeClass = (kid: string, node: GraphNode) => act((ctx, family) => afterClass(ctx, family, { kid, node: node.id, kind: kindFor(node) }));

/** 试做的题。没有能用的就是空的；做得对不对都不存 */
export const tryQuestions = (node: GraphNode): Question[] => (canAsk(node) ? createQuiz(node, TRY).questions.slice(0, TRY) : []);
export const canTry = canAsk;

const draftName = (node: string) => `prep/${node}`;
/** 写到一半的“哪里没看懂”，只留在这台设备上 */
export const loadDoubt = (kid: string, node: string): Promise<string> => loadDraft(kid, draftName(node));
export const keepDoubt = (kid: string, node: string, text: string): Promise<void> => keepDraft(kid, draftName(node), text);

export async function storePrep(kid: string, node: string, doubt: string): Promise<void> {
  await act((ctx, family) => finishPrep(ctx, family, { kid, node, doubt }));
  await keepDoubt(kid, node, '').catch(() => {});
}
