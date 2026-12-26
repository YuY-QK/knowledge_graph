import { starPath } from './star.ts';

export interface RailStep {
  title: string;
  about: string;
  state: 'done' | 'now' | 'todo';
  /** 下面的小标签：做完了、约几分钟 */
  note: string;
}

const STAR = starPath(27);

/** 一条横着的进度条，几步连在一起：做完的是星星，正在做的最大 */
export function StepRail({ label, steps }: { label: string; steps: RailStep[] }) {
  return (
    <ol class="rail" aria-label={label}>
      {steps.map(({ title, about, state, note }, i) => (
        <li key={i} class={state} {...(state === 'now' && { 'aria-current': 'step' })}>
          <svg viewBox="-52 -52 104 104" aria-hidden="true">
            <circle r={state === 'now' ? 48 : 38} />
            {state === 'done' ? (
              <>
                <path class="star" d={STAR} />
                <path class="tick" d="M-9 1l6 7 12-14" />
              </>
            ) : (
              <text text-anchor="middle" dominant-baseline="central">
                {i + 1}
              </text>
            )}
          </svg>
          <div>
            <b>{title}</b>
            <span>{about}</span>
          </div>
          <em>{note}</em>
        </li>
      ))}
    </ol>
  );
}
