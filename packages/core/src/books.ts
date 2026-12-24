import type { Book } from './content.ts';
import { bookOrder, type Graph, type GraphNode } from './graph.ts';
import { scopeGrade, type KidView } from './kid-view.ts';

const GRADES = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '初一', '初二', '初三'];
export const MAX_GRADE = GRADES.length;

export const gradeName = (grade: number): string => GRADES[grade - 1] ?? `${grade}年级`;
export const bookName = ({ grade, term }: Pick<Book, 'grade' | 'term'>): string => `${gradeName(grade)}${term === 1 ? '上册' : '下册'}`;

/** 从一年级上册到初三下册 */
export const ALL_BOOKS: readonly Book[] = GRADES.flatMap((_, i): Book[] => [{ grade: i + 1, term: 1 }, { grade: i + 1, term: 2 }]);

/** 认出“一年级上册”“五下”“5年级下”“七年级上册”“初一上”这些写法 */
export function readBook(text: string): Book | null {
  const found = /^(?:小学|人教版)?(初)?([一二三四五六七八九1-9])(?:年级)?(?:第)?([上下])(?:册|学期)?$/.exec(text.replace(/\s/g, ''));
  if (!found) return null;
  const [, junior, digit = '', term] = found;
  const n = /\d/.test(digit) ? Number(digit) : '一二三四五六七八九'.indexOf(digit) + 1;
  const grade = junior ? n + 6 : n;
  return grade > MAX_GRADE ? null : { grade, term: term === '上' ? 1 : 2 };
}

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

/** 写明第几单元的按号排，“综合与实践”这类没有号的跟在后面，没写单元的（自己加的）放在最后 */
const place = (unit: string): number => (unit === '' ? Infinity : Number(/^第\s*(\d+)\s*单元/.exec(unit)?.[1] ?? 999));

/** 同一册的知识点按课本单元分开，单元里先后不变 */
export function byUnit(nodes: readonly GraphNode[]): [unit: string, nodes: GraphNode[]][] {
  const units = new Map<string, GraphNode[]>();
  for (const node of nodes) units.set(node.book.unit ?? '', [...(units.get(node.book.unit ?? '') ?? []), node]);
  return [...units].sort(([a], [b]) => (place(a) === place(b) ? 0 : place(a) - place(b)));
}
