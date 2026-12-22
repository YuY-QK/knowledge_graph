import { bookOrder, type Graph, type GraphNode } from './graph.ts';
import { scopeGrade, type KidView } from './kid-view.ts';

/** 小学六年，上下册 */
const LAST_GRADE = 6;

/** 一册书学得怎么样 */
export interface BookProgress {
  /** bookOrder 的值，用来认这一册 */
  order: number;
  grade: number;
  term: 1 | 2;
  /** 按先后排好。空的表示内容还没加进来 */
  nodes: GraphNode[];
  /** 点亮过的个数，后来变暗的也算 */
  done: number;
  /** 其中变暗的个数 */
  dim: number;
  /** 有内容，而且每一颗都点亮过 */
  finished: boolean;
}

/** 从一年级上册排到六年级下册；家长在更高年级加了知识点，就接着往后排 */
export function bookList(graph: Graph, view: Pick<KidView, 'star'>): BookProgress[] {
  const last = Math.max(LAST_GRADE, ...graph.nodes.map((node) => node.book.grade));
  return Array.from({ length: last * 2 }, (_, i) => {
    const grade = Math.floor(i / 2) + 1;
    const term = i % 2 ? 2 : 1;
    const order = bookOrder({ grade, term });
    const nodes = graph.nodes.filter((node) => bookOrder(node.book) === order);
    const states = nodes.map((node) => view.star(node.id).state);
    const dim = states.filter((state) => state === 'dim').length;
    const done = states.filter((state) => state === 'lit').length + dim;
    return { order, grade, term, nodes, done, dim, finished: nodes.length > 0 && done === nodes.length };
  });
}

/** 打开时看哪一册：本年级里第一本没学完的；都学完了，看已经开始学的下一本 */
export function currentBook(books: readonly BookProgress[], graph: Graph, grade: number): BookProgress {
  const scope = scopeGrade(graph, grade);
  const own = books.filter((book) => book.nodes.length > 0 && (book.grade === scope || (book.grade > scope && book.done > 0)));
  return own.find((book) => !book.finished) ?? own.at(-1) ?? books[0]!;
}

/** 这一册里下一颗要点亮的：先挑学过的，再按顺序挑没学的；都点亮过就没有 */
export function nextStar(book: BookProgress, view: Pick<KidView, 'star'>): GraphNode | undefined {
  const waiting = (state: string) => book.nodes.find((node) => view.star(node.id).state === state);
  return waiting('ready') ?? waiting('unlearned');
}

/** 后面第一本有内容、还没学完的 */
export const nextBook = (books: readonly BookProgress[], after: BookProgress): BookProgress | undefined =>
  books.find((book) => book.order > after.order && book.nodes.length > 0 && !book.finished);
