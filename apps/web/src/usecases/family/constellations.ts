import { bookList, constellations, type Constellation, type Graph, type Kid } from '@kg/core';
import { kidView } from './store.ts';

/** 这个孩子现在连成的全部星座 */
export function finishedConstellations(kid: Kid, graph: Graph): Constellation[] {
  const view = kidView(kid);
  return bookList(graph, view).flatMap((book) => constellations(book, view)).filter(({ finished }) => finished);
}
