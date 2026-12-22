import { labelWidth, type Point, type StarState } from '@kg/core';
import { STATE_LABEL, starPath } from '../../ui/index.ts';

const FULL = starPath(23);
/** 没学的小一圈 */
const SMALL = starPath(18);

interface Props {
  id: string;
  title: string;
  at: Point;
  star: StarState;
  task: boolean;
  /** 下一颗要点亮的，轻轻发光，提醒点这里 */
  next: boolean;
  mistakes: number;
  /** 有讲解等家长评价 */
  waiting: boolean;
  selected: boolean;
  onPath: boolean;
  justLit: boolean;
  onOpen: () => void;
  onActivate: () => void;
  onFocus: (element: Element) => void;
}

export function Star({ id, title, at, star, task, next, mistakes, waiting, selected, onPath, justLit, onOpen, onActivate, onFocus }: Props) {
  const names = ['nd', star.state, selected && 'selected', onPath && 'on-path', justLit && 'pop'];
  const label = [title, STATE_LABEL[star.state], task && '有任务', mistakes > 0 && `${mistakes} 道错题没订正`, waiting && '讲解等家长评价'];
  return (
    <g
      class={names.filter(Boolean).join(' ')}
      transform={`translate(${at.x} ${at.y})`}
      data-node={id}
      role="button"
      tabIndex={0}
      aria-label={label.filter(Boolean).join('，')}
      aria-current={selected ? 'true' : undefined}
      onClick={onActivate}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
      }}
      onFocus={(event) => onFocus(event.currentTarget)}
    >
      <rect class="hit" x={-26} y={-26} width={66 + labelWidth(title)} height={52} rx={26} />
      {star.state === 'lit' && <circle class="halo" r={32 + 16 * star.glow} style={{ opacity: 0.35 + 0.65 * star.glow }} />}
      {justLit && <circle class="burst" r={26} />}
      {next && <circle class="beckon" r={40} />}
      {task && <circle class="task-ring" r={31} />}
      <path class="core" d={star.state === 'unlearned' ? SMALL : FULL} />
      <text class="name" x={34} y={5}>
        {title}
      </text>
      {mistakes > 0 && (
        <g class="badge" transform="translate(17 -17)" aria-hidden="true">
          <circle r={11} />
          <text y={5}>{mistakes}</text>
        </g>
      )}
      {waiting && (
        <g class="badge explain" transform="translate(-17 -17)" aria-hidden="true">
          <circle r={11} />
          <text y={5}>讲</text>
        </g>
      )}
    </g>
  );
}
