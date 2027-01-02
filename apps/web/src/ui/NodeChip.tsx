import type { StarState } from '@kg/core';
import { starPath } from './star.ts';

export type StateName = StarState['state'];

export const STATE_LABEL: Record<StateName, string> = { lit: '亮着', ready: '待点亮', dim: '该复习', unlearned: '没学' };

const FULL = starPath(8.2);
const SMALL = starPath(6.4);
/** 该复习的外面绕一圈，留个口子，像转一圈又回来 */
const ROUND = 'M4.5 -7.8A9 9 0 1 1 -4.5 -7.8';

/** 四种状态的小图标，和星图上的星星一个样子：亮着是黄色实心，该复习的也是黄色、外面绕一圈橙色，待点亮是黄边空心，没学是小一圈的灰边空心 */
export function StateIcon({ state }: { state: StateName }) {
  return (
    <svg class={`state-icon ${state}`} viewBox="-10 -10 20 20" aria-hidden="true">
      <path d={state === 'unlearned' || state === 'dim' ? SMALL : FULL} />
      {state === 'dim' && <path class="due" d={ROUND} />}
    </svg>
  );
}

interface Props {
  state: StateName;
  label: string;
  onClick: () => void;
}

/** 知识点标签：状态图标 + 名字 */
export function NodeChip({ state, label, onClick }: Props) {
  return (
    <button type="button" class="chip" aria-label={`${label}，${STATE_LABEL[state]}`} onClick={onClick}>
      <StateIcon state={state} />
      {label}
    </button>
  );
}
