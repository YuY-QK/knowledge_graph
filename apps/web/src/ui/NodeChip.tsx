import type { StarState } from '@kg/core';
import { starPath } from './star.ts';

export type StateName = StarState['state'];

export const STATE_LABEL: Record<StateName, string> = { lit: '亮着', ready: '待点亮', dim: '变暗', unlearned: '没学' };

const FULL = starPath(8.2);
const SMALL = starPath(6.4);

/** 四种状态的小图标，和星图上的星星一个样子：亮着是黄色实心，变暗是灰蓝实心，待点亮是黄边空心，没学是小一圈的灰边空心 */
export function StateIcon({ state }: { state: StateName }) {
  return (
    <svg class={`state-icon ${state}`} viewBox="-10 -10 20 20" aria-hidden="true">
      <path d={state === 'unlearned' ? SMALL : FULL} />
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
