import { labelWidth, type Point } from '@kg/core';
import { starPath } from '../../ui/index.ts';
import { starLabel, type StarInfo } from './stars.ts';

const FULL = starPath(23);
/** 没学的小一圈 */
const SMALL = starPath(18);

interface Props {
  info: StarInfo;
  at: Point;
  onOpen: () => void;
  onActivate: () => void;
  onFocus: (element: Element) => void;
}

export function Star({ info, at, onOpen, onActivate, onFocus }: Props) {
  const { node, star, task, next, mistakes, waiting, selected, onPath, justLit } = info;
  const names = ['nd', star.state, selected && 'selected', onPath && 'on-path', justLit && 'pop'];
  return (
    <g
      class={names.filter(Boolean).join(' ')}
      transform={`translate(${at.x} ${at.y})`}
      data-node={node.id}
      role="button"
      tabIndex={0}
      aria-label={starLabel(info)}
      aria-current={selected ? 'true' : undefined}
      onClick={onActivate}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
      }}
      onFocus={(event) => onFocus(event.currentTarget)}
    >
      <rect class="hit" x={-26} y={-26} width={66 + labelWidth(node.title)} height={52} rx={26} />
      {star.state === 'lit' && <circle class="halo" r={32 + 16 * star.glow} style={{ opacity: 0.35 + 0.65 * star.glow }} />}
      {justLit && <circle class="burst" r={26} />}
      {selected && !justLit && <circle class="burst found" r={26} />}
      {next && <circle class="beckon" r={40} />}
      {task && <circle class="task-ring" r={31} />}
      <path class="core" d={star.state === 'unlearned' ? SMALL : FULL} />
      <text class="name" x={34} y={5}>
        {node.title}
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
