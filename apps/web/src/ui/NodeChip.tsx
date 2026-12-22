import type { StarState } from '@kg/core';

export type StateName = StarState['state'];

export const STATE_LABEL: Record<StateName, string> = { lit: '亮着', ready: '待点亮', dim: '变暗', unlearned: '没学' };

const ICON: Record<StateName, preact.JSX.Element> = {
  lit: <circle cx="9" cy="9" r="8" style={{ fill: 'var(--star)', stroke: 'var(--star-line)' }} />,
  dim: (
    <>
      <circle cx="9" cy="9" r="8" style={{ fill: 'var(--muted)' }} />
      <path d="M5 9h8" style={{ stroke: 'var(--paper)', strokeWidth: 2 }} />
    </>
  ),
  ready: <circle cx="9" cy="9" r="6.5" style={{ fill: 'none', stroke: 'var(--primary)', strokeWidth: 3 }} />,
  unlearned: <circle cx="9" cy="9" r="7" style={{ fill: 'none', stroke: 'var(--muted)', strokeWidth: 2, strokeDasharray: '3 3' }} />,
};

/** 四种状态的小图标，形状各不相同 */
export function StateIcon({ state }: { state: StateName }) {
  return (
    <svg class="state-icon" viewBox="0 0 18 18" aria-hidden="true">
      {ICON[state]}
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
