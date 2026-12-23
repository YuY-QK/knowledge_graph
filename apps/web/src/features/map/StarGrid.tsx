import type { BookProgress } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Mark, STATE_LABEL, StateIcon, type StateName } from '../../ui/index.ts';
import type { StarFilter } from '../app/state.ts';
import { bookName, describeLight } from '../common/describe.ts';
import { byUnit } from '../common/units.ts';
import { inFilter, starLabel, type StarInfo } from './stars.ts';

interface Props {
  infos: readonly StarInfo[];
  books: readonly BookProgress[];
  /** 打开时停在哪一册、哪一颗 */
  book: number;
  target: string | undefined;
  /** 变了就回到打开时的位置 */
  resetKey: string;
  filter: StarFilter;
  onFilter: (filter: StarFilter) => void;
  onOpen: (node: string) => void;
  top: ComponentChildren;
  tools: ComponentChildren;
}

const STATES: StateName[] = ['lit', 'ready', 'dim', 'unlearned'];
/** 选了一种却一颗也没有时怎么说 */
const EMPTY: Record<StarFilter, string> = {
  all: '还没有知识点，请家长在“内容”里加。',
  lit: '还没有亮着的星星，点亮一颗就会出现在这里。',
  ready: '没有等着点亮的星星。',
  dim: '没有变暗的星星，都记得牢牢的！',
  unlearned: '每一颗都学过了，真棒！',
  mistakes: '没有要订正的错题，真棒！',
};

/** 列表：全部知识点按册、按单元排成格子，一眼看清名字和状态 */
export function StarGrid({ infos, books, book, target, resetKey, filter, onFilter, onOpen, top, tools }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const selected = infos.find((info) => info.selected)?.node.id;
  const find = (selector: string) => list.current!.querySelector<HTMLElement>(selector);
  /** 册名一直贴在顶上，量位置时要让开它 */
  const scrollTo = (element: HTMLElement | null, gap: number) => {
    if (element) list.current!.scrollTop += element.getBoundingClientRect().top - list.current!.getBoundingClientRect().top - gap;
  };

  // 换一种看，从头开始；和换册一起变时，由下面那段决定停在哪
  const first = useRef(true);
  useLayoutEffect(() => {
    if (!first.current) list.current!.scrollTop = 0;
    first.current = false;
  }, [filter]);
  // 打开时停在这一册；目标在下面看不到，再往下挪一点
  useLayoutEffect(() => {
    scrollTo(find(`[data-book="${book}"]`), 0);
    show(selected ?? target);
  }, [resetKey]);
  // 从面板里点过来的，要看得到它
  useEffect(() => show(selected), [selected]);

  function show(id: string | undefined) {
    const cell = id === undefined ? null : find(`[data-node="${id}"]`);
    if (!cell) return;
    const [box, frame] = [cell.getBoundingClientRect(), list.current!.getBoundingClientRect()];
    if (box.top < frame.top + 64 || box.bottom > frame.bottom - 80) scrollTo(cell, frame.height / 2 - box.height / 2);
  }

  const count = (one: StarFilter) => infos.filter((info) => inFilter(info, one)).length;
  // 正在看的那颗一直留着，不会点着点着就不见了
  const shown = new Map(infos.filter((info) => inFilter(info, filter) || info.selected).map((info) => [info.node.id, info]));
  const filters: { value: StarFilter; label: string; icon?: ComponentChildren }[] = [
    { value: 'all', label: '全部' },
    ...STATES.map((state) => ({ value: state, label: STATE_LABEL[state], icon: <StateIcon state={state} /> })),
    { value: 'mistakes', label: '有错题', icon: <i class="dot" /> },
  ];

  return (
    <div class="star-map as-grid">
      {top}
      <div class="grid-filter" role="group" aria-label="只看哪些">
        {filters.map(({ value, label, icon }) => (
          <button type="button" key={value} class={value === filter ? undefined : 'on-night'} aria-pressed={value === filter} onClick={() => onFilter(value)}>
            {icon}
            {label}
            <small>{count(value)}</small>
          </button>
        ))}
      </div>
      <div class="grid-list" ref={list} role="region" aria-label="知识点列表" tabIndex={0}>
        {shown.size === 0 && <p class="grid-empty">{EMPTY[filter]}</p>}
        {books.map((one) => {
          const nodes = one.nodes.filter((node) => shown.has(node.id));
          if (nodes.length === 0) return null;
          return (
            <section key={one.order} data-book={one.order} class={one.order === book ? 'now' : undefined}>
              <h3>
                {bookName(one)}
                <span class="bar" aria-hidden="true">
                  <i style={{ width: `${(one.done / one.nodes.length) * 100}%` }} />
                </span>
                <small>
                  {one.done}/{one.nodes.length}
                </small>
              </h3>
              {byUnit(nodes).map(([unit, own]) => (
                <div class="unit" key={unit}>
                  {unit && <h4>{unit}</h4>}
                  <div class="star-cells">
                    {own.map((node) => (
                      <Cell key={node.id} info={shown.get(node.id)!} onOpen={() => onOpen(node.id)} />
                    ))}
                  </div>
                </div>
              ))}
            </section>
          );
        })}
      </div>
      <div class="map-tools">{tools}</div>
    </div>
  );
}

function Cell({ info, onOpen }: { info: StarInfo; onOpen: () => void }) {
  const { node, star, task, next, mistakes, waiting, selected, onPath, justLit } = info;
  const names = ['cell', star.state, !selected && 'on-night', onPath && 'on-path', next && 'next', justLit && 'pop'];
  return (
    <button type="button" class={names.filter(Boolean).join(' ')} data-node={node.id} aria-label={starLabel(info)} aria-current={selected ? 'true' : undefined} onClick={onOpen}>
      <StateIcon state={star.state} />
      <span>
        <b>{node.title}</b>
        <small>{task ? '有任务' : next ? '下一颗' : describeLight(star)}</small>
      </span>
      {waiting && <Mark tone="explain">讲</Mark>}
      {mistakes > 0 && <Mark>{mistakes}</Mark>}
    </button>
  );
}
