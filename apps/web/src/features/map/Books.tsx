import type { BookProgress } from '@kg/core';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from '../../ui/Icon.tsx';
import { bookName } from '../common/describe.ts';

interface Props {
  books: readonly BookProgress[];
  /** 正在看哪一册 */
  current: number;
  onPick: (order: number) => void;
}

/** 星图上面的一排册名：看每册学了多少，点一下换着看，不用改年级 */
export function Books({ books, current, onPick }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const finishedCount = books.filter((book) => book.finished).length;
  useEffect(() => {
    const row = list.current!;
    const button = row.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (button) row.scrollTo({ left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2 });
    // “0/29”变成“学完了”会变宽，把后面的挤偏，要重新对准
  }, [current, finishedCount]);
  return (
    <div class="books" role="group" aria-label="看哪一册" ref={list}>
      {books.map(({ order, grade, term, nodes, done, finished }) => (
        <button
          type="button"
          key={order}
          disabled={nodes.length === 0}
          aria-pressed={order === current}
          aria-label={`${bookName({ grade, term })}，${nodes.length === 0 ? '还没加' : `${nodes.length} 颗学会了 ${done} 颗`}`}
          onClick={() => onPick(order)}
        >
          {bookName({ grade, term })}
          <small>{nodes.length === 0 ? '还没加' : finished ? <>学完了 <Icon name="check" /></> : `${done}/${nodes.length}`}</small>
        </button>
      ))}
    </div>
  );
}
