import { describe, expect, it } from 'vitest';
import {
  bookList, bookOrder, buildGraph, createKidView, currentBook, mapNodes, nextBook, nextStar, type NodeDoc, type Progress,
} from '../src/index.ts';

const node = (id: string, grade: number, term: 1 | 2, requires: string[] = []): NodeDoc => ({
  id, title: id, book: { grade, term }, requires, summary: '', example: '', keyPoints: [], quizzes: [],
});
const graph = buildGraph([node('a', 1, 1), node('b', 1, 1, ['a']), node('c', 2, 1, ['b']), node('d', 5, 2, ['c']), node('e', 5, 2)], []);
const DAY = 86_400_000;

/** level 为 -1 是没学；daysAgo 够大就变暗 */
function kid(grade: number, levels: Record<string, number>, daysAgo = 0) {
  const progress = new Map<string, Progress>();
  for (const [id, level] of Object.entries(levels)) progress.set(id, { learned: level >= 0, level: Math.max(0, level), last: -daysAgo * DAY, lastDay: '' });
  const view = createKidView({ graph, grade, progress, mistakes: [], pace: 'std', now: 0 });
  const books = bookList(graph, view);
  return { view, books, current: currentBook(books, graph, grade) };
}
const name = ({ grade, term }: { grade: number; term: number }) => `${grade}-${term}`;

describe('每一册的进度', () => {
  it('列出小学 12 册，没内容的是空的', () => {
    const { books } = kid(1, {});
    expect(books).toHaveLength(12);
    expect(books.filter((b) => b.nodes.length > 0).map(name)).toEqual(['1-1', '2-1', '5-2']);
    expect(books[1]).toMatchObject({ nodes: [], finished: false });
  });
  it('点亮过才算；变暗的也算学完，但要数出来', () => {
    expect(kid(1, { a: 1, b: 0 }).books[0]).toMatchObject({ done: 1, dim: 0, finished: false });
    expect(kid(1, { a: 1, b: 1 }).books[0]).toMatchObject({ done: 2, dim: 0, finished: true });
    expect(kid(1, { a: 1, b: 1 }, 30).books[0]).toMatchObject({ done: 2, dim: 2, finished: true });
  });
});

describe('打开时看哪一册', () => {
  it('本年级没学完就看本年级，不管更低年级有没有点亮', () => {
    expect(name(kid(5, { a: 0 }).current)).toBe('5-2');
    expect(name(kid(1, {}).current)).toBe('1-1');
  });
  it('学完了留在这一册；开始学下一册以后才跳过去', () => {
    expect(name(kid(1, { a: 1, b: 1 }).current)).toBe('1-1');
    expect(name(kid(1, { a: 1, b: 1, d: 1 }).current)).toBe('5-2');
  });
  it('年级还没有内容时，看最接近的', () => {
    expect(name(kid(4, {}).current)).toBe('2-1');
  });
});

describe('下一步', () => {
  it('先点亮学过的，再按顺序；都点亮过就没有', () => {
    const next = (levels: Record<string, number>) => {
      const { books, view } = kid(1, levels);
      return nextStar(books[0]!, view)?.id;
    };
    expect(next({})).toBe('a');
    expect(next({ b: 0 })).toBe('b');
    expect(next({ a: 1 })).toBe('b');
    expect(next({ a: 1, b: 1 })).toBeUndefined();
  });
  it('跳过没有内容和学完的册', () => {
    const { books } = kid(1, { a: 1, b: 1, c: 1 });
    expect(name(nextBook(books, books[0]!)!)).toBe('5-2');
    expect(nextBook(books, books.at(-1)!)).toBeUndefined();
  });
});

describe('星图上画哪些', () => {
  it('看别的册时，加上那一册和它的前置', () => {
    const { view } = kid(1, {});
    expect(view.visible).toEqual(['a', 'b', 'c']);
    expect(mapNodes(graph, view.visible, bookOrder({ grade: 1, term: 1 }))).toEqual(['a', 'b', 'c']);
    expect(mapNodes(graph, view.visible, bookOrder({ grade: 5, term: 2 }))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});
