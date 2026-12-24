import { bookList, constellations, currentBook, type Graph, type Kid } from '@kg/core';
import { Notice, Sheet } from '../../ui/index.ts';
import { kidView } from '../../usecases/family/store.ts';
import { bookName } from '../common/describe.ts';
import { Art } from './Art.tsx';

/** 星座册：正在学的那一册在前，后面是点亮过星星的别的册，新的在前 */
export function Album({ kid, graph, onClose }: { kid: Kid; graph: Graph; onClose: () => void }) {
  const view = kidView(kid);
  const books = bookList(graph, view);
  const now = currentBook(books, graph, kid.grade);
  const shown = [now, ...books.filter((book) => book !== now && book.done > 0).reverse()]
    .map((book) => ({ book, list: constellations(book, view) }))
    .filter(({ list }) => list.length > 0);
  const count = shown.flatMap(({ list }) => list).filter(({ finished }) => finished).length;
  return (
    <Sheet title={`${kid.name}的星座册`} wide onClose={onClose}>
      <p class="album-top">{count > 0 ? `已经连成 ${count} 个星座。` : '还没有连成的星座。'}一个单元的星星都点亮过，就会连成一个图案。</p>
      {shown.length === 0 && <Notice>还没有分好单元的知识点，暂时没有星座。</Notice>}
      {shown.map(({ book, list }) => (
        <section key={book.order} class="album" aria-label={bookName(book)}>
          <h3>
            {bookName(book)}
            <small>
              连成 {list.filter(({ finished }) => finished).length}/{list.length}
            </small>
          </h3>
          <ul>
            {list.map((one) => (
              <li key={one.id} class={one.finished ? 'on-night finished' : 'on-night'}>
                <Art of={one} view={view} />
                <b>{one.finished ? `${one.shape.name}座` : `还差 ${one.left} 颗`}</b>
                <span>{one.unit}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}
