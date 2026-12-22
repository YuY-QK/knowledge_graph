import { labelWidth, type Point, type StarState } from '@kg/core';
import { STATE_LABEL } from '../../ui/index.ts';

const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 5.5 : 13;
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
}).join('') + 'Z';

interface Props {
  id: string;
  title: string;
  at: Point;
  star: StarState;
  task: boolean;
  mistakes: number;
  selected: boolean;
  onPath: boolean;
  justLit: boolean;
  onOpen: () => void;
  onActivate: () => void;
  onFocus: (element: Element) => void;
}

export function Star({ id, title, at, star, task, mistakes, selected, onPath, justLit, onOpen, onActivate, onFocus }: Props) {
  const names = ['nd', star.state, selected && 'selected', onPath && 'on-path', justLit && 'pop'];
  const label = [title, STATE_LABEL[star.state], task && '有任务', mistakes > 0 && `${mistakes} 道错题没订正`];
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
      {star.state === 'lit' && <circle class="halo" r={28 + 14 * star.glow} style={{ opacity: 0.35 + 0.65 * star.glow }} />}
      {task && <circle class="task-ring" r={30} />}
      <circle class="core" r={21} />
      {(star.state === 'lit' || star.state === 'dim') && <path class="shape" d={STAR} />}
      <text class="name" x={34} y={5}>
        {title}
      </text>
      {mistakes > 0 && (
        <g class="badge" transform="translate(17 -17)" aria-hidden="true">
          <circle r={11} />
          <text y={5}>{mistakes}</text>
        </g>
      )}
    </g>
  );
}
