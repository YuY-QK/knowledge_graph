import { foldLabel, NAME_ROW, NAME_TOP, starBox, type Point, type RelatedKind } from '@kg/core';
import { starPath } from '../../ui/index.ts';
import { RELATED_NAME, starLabel, type StarInfo } from './stars.ts';

const FULL = starPath(23);
/** 没学的小一圈 */
const SMALL = starPath(18);
/** 该复习的外面绕一圈，留个口子；选中的圈、有任务的圈让到它外面 */
const ROUND = 'M15.5 -26.8A31 31 0 1 1 -15.5 -26.8';

interface Props {
  info: StarInfo;
  at: Point;
  /** 和正在看的那颗是什么关系 */
  kind: RelatedKind | undefined;
  onOpen: () => void;
  onActivate: () => void;
  onFocus: (element: Element) => void;
}

/** 一颗星，名字写在下面 */
export function Star({ info, at, kind, onOpen, onActivate, onFocus }: Props) {
  const { node, star, task, next, mistakes, waiting, selected, onPath, justLit } = info;
  const names = ['nd', star.state, selected && 'selected', kind && `related tone-${kind}`, onPath && 'on-path', task && 'has-task', justLit && 'pop'];
  const { left, right, top, bottom } = starBox(node.title);
  const outer = star.state === 'dim' ? 5 : 0;
  return (
    <g
      class={names.filter(Boolean).join(' ')}
      transform={`translate(${at.x} ${at.y})`}
      data-node={node.id}
      role="button"
      tabIndex={0}
      aria-label={[starLabel(info), kind && RELATED_NAME[kind]].filter(Boolean).join('，')}
      aria-current={selected ? 'true' : undefined}
      onClick={onActivate}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
      }}
      onFocus={(event) => onFocus(event.currentTarget)}
    >
      <rect class="hit" x={left} y={top} width={right - left} height={bottom - top} rx={18} />
      {star.state === 'lit' && <circle class="halo" r={32 + 16 * star.glow} style={{ opacity: 0.35 + 0.65 * star.glow }} />}
      {justLit && <circle class="burst" r={26} />}
      {star.state === 'dim' && <path class="due" d={ROUND} />}
      {selected && <circle class="ring" r={33 + outer} />}
      {selected && !justLit && <circle class="burst found" r={26} />}
      {next && <circle class="beckon" r={40} />}
      {task && !selected && <circle class="task-ring" r={31 + outer} />}
      <path class="core" d={star.state === 'unlearned' ? SMALL : FULL} />
      {foldLabel(node.title).map((line, i) => (
        <text key={i} class="name" y={NAME_TOP + i * NAME_ROW}>
          {line}
        </text>
      ))}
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
