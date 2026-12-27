import { byUnit, constellations, nextBook, type BookProgress, type Graph, type GraphNode, type Kid, type KidView } from '@kg/core';
import { Button, Icon, Mark, Notice, STATE_LABEL, StateIcon, type StateName } from '../../ui/index.ts';
import type { Dispatch } from '../app/state.ts';
import { bookName } from '../common/describe.ts';

const LEGEND: { state: StateName; meaning: string }[] = [
  { state: 'lit', meaning: '学会了' },
  { state: 'ready', meaning: '学过了' },
  { state: 'dim', meaning: '该复习了' },
  { state: 'unlearned', meaning: '还没开始' },
];

interface Props {
  kid: Kid;
  graph: Graph;
  view: KidView;
  books: readonly BookProgress[];
  book: BookProgress;
  next: GraphNode | undefined;
  goTo: (node: string) => void;
  dispatch: Dispatch;
}

/** 星星：这一册的每一颗，按单元排。点一颗，星图移过去，卡片也打开 */
export function MyStars({ kid, graph, view, books, book, next, goTo, dispatch }: Props) {
  const later = book.finished ? nextBook(books, book) : undefined;
  const formed = books.flatMap((one) => constellations(one, view)).filter(({ finished }) => finished).length;
  return (
    <div class="home-page" role="tabpanel" aria-label="星星">
      <section class="book-card on-night">
        <h3>
          {bookName(book)}
          <small>
            {book.done}/{book.nodes.length}
          </small>
        </h3>
        <p class="hint">点一颗就能找到它。想看别的册，点星图右下角的“列表”，再选册名。</p>
        {byUnit(book.nodes).map(([unit, nodes]) => (
          <div class="unit" key={unit}>
            {unit && <h4>{unit}</h4>}
            <div class="unit-stars">
              {nodes.map((node) => {
                const { state } = view.star(node.id);
                const mistakes = view.openMistakes(node.id);
                return (
                  <button
                    type="button"
                    key={node.id}
                    class={node === next ? `${state} next` : state}
                    aria-label={`${node.title}，${STATE_LABEL[state]}${mistakes > 0 ? `，${mistakes} 道错题没订正` : ''}${node === next ? '，下一颗' : ''}`}
                    onClick={() => goTo(node.id)}
                  >
                    <StateIcon state={state} />
                    <span>{node.title}</span>
                    {mistakes > 0 && <Mark>{mistakes}</Mark>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>
      <Button variant="soft" wide onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'constellations', kid: kid.id } })}>
        <Icon name="constellation" />
        我的星座册（连成了 {formed} 个）
      </Button>
      {later && (
        <Button variant="star" wide onClick={() => dispatch({ type: 'pickBook', book: later.order })}>
          去看{bookName(later)}
        </Button>
      )}
      {graph.nodes.length === 0 && <Notice>还没有知识点，请家长在“内容”里加。</Notice>}
      <ul class="legend" aria-label="图例">
        {LEGEND.map(({ state, meaning }) => (
          <li key={state}>
            <StateIcon state={state} />
            <span>
              <b>{STATE_LABEL[state]}</b>：{meaning}
            </span>
          </li>
        ))}
        <li>
          <Mark>1</Mark>
          <span>
            <b>数字</b>：有几道错题
          </span>
        </li>
        <li>
          <Mark tone="explain">讲</Mark>
          <span>
            <b>讲</b>：等家长评价
          </span>
        </li>
      </ul>
    </div>
  );
}
