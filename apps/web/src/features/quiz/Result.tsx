import { bookList, bookOrder, nextBook, nextStar, type Constellation, type Graph, type GraphNode, type Kid, type PassRule } from '@kg/core';
import { useEffect, useRef } from 'preact/hooks';
import { BigStar, Button } from '../../ui/index.ts';
import { kidView } from '../../usecases/family/store.ts';
import type { Step } from '../app/state.ts';
import { bookName } from '../common/describe.ts';
import { Formed } from '../constellation/Formed.tsx';
import { Roots } from '../kid/Roots.tsx';

interface Props {
  kid: Kid;
  rule: PassRule;
  graph: Graph;
  node: GraphNode;
  total: number;
  /** 最后答对的题数，补对的也算 */
  right: number;
  /** 做错过几次 */
  mistakes: number;
  passed: boolean;
  /** 做之前就学会过，这次算复习 */
  known: boolean;
  /** 这次连成的星座 */
  formed: readonly Constellation[];
  /** 路线里的一步：做完接着走，不推荐别的 */
  onRoute: boolean;
  onAgain: () => void;
  /** 打开卡片；带上册别时，星图也换到那一册 */
  onOpen: (node: string, book?: number, step?: Step) => void;
  /** 换一册看 */
  onBook: (book: number) => void;
  onClose: () => void;
}

export function Result({ kid, rule, graph, node, total, right, mistakes, passed, known, formed, onRoute, onAgain, onOpen, onBook, onClose }: Props) {
  // 这时已经存好了，读到的是做完以后的星图
  const view = kidView(kid);
  const star = view.star(node.id);
  const books = bookList(graph, view);
  const book = books.find(({ order }) => order === bookOrder(node.book))!;
  const next = nextStar(book, view);
  const later = book.finished ? nextBook(books, book) : undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current!.focus(), []);

  if (!passed) {
    const roots = view.roots(node.id).length > 0;
    return (
      <div class="quiz-end">
        <h3 tabIndex={-1} ref={heading}>
          答对了 {right} 道，还差一点点
        </h3>
        <p>
          做错的题已经记下来了。{known ? '星星还亮着，' : ''}先回去看看，再来一次，{rule === 'one' && total >= 3 ? '最多错 1 道' : '都做对'}就{known ? '行了' : '能点亮'}。
        </p>
        {roots && (
          <>
            <h4>也可以先去复习</h4>
            <Roots node={node.id} graph={graph} view={view} onOpen={(id) => onOpen(id)} />
          </>
        )}
        <div class="quiz-buttons">
          <Button variant="star" onClick={onAgain}>
            再做一次
          </Button>
          <Button variant="soft" onClick={() => onOpen(node.id, undefined, 'learn')}>
            回去再看看
          </Button>
          {onRoute && (
            <Button variant="soft" onClick={onClose}>
              接着走路线
            </Button>
          )}
        </div>
      </div>
    );
  }

  const score = mistakes === 0 ? `${total} 道全对` : right === total ? '做错的也补对了' : `答对了 ${right} 道，做错的已经记下来`;
  return (
    <div class="quiz-end">
      {formed.length > 0 ? <Formed list={formed} view={view} /> : <BigStar />}
      <h3 tabIndex={-1} ref={heading}>
        「{node.title}」{known ? '记得更牢了' : '亮起来了'}！
      </h3>
      <p>
        {score}
        {star.state === 'lit' && `，大约 ${star.daysLeft} 天后再复习一次`}。
      </p>
      <p class="book-line">
        {bookName(node.book)}
        {book.finished ? `学完了，${book.nodes.length} 颗星全点亮过！` : `还差 ${book.nodes.length - book.done} 颗就学完了`}
      </p>
      <div class="quiz-buttons">
        {!onRoute && next && (
          <Button variant="star" wide onClick={() => onOpen(next.id, book.order)}>
            下一颗：{next.title}
          </Button>
        )}
        {!onRoute && later && (
          <Button variant="star" wide onClick={() => onBook(later.order)}>
            去看{bookName(later)}
          </Button>
        )}
        <Button variant={onRoute ? 'star' : 'soft'} wide onClick={onClose}>
          {onRoute ? '接着走今天的路线' : '回星图看看'}
        </Button>
      </div>
    </div>
  );
}
