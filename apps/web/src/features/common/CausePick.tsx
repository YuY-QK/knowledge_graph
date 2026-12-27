import type { MistakeCause } from '@kg/core';
import { OptionGroup } from '../../ui/index.ts';
import { causeName } from './describe.ts';

const CAUSES = ['lost', 'slip', 'misread'] as const;

/** 标错因。可以不标；再点一下选中的，就是不标了 */
export function CausePick({ label, value, onChange }: { label: string; value: MistakeCause | null; onChange: (cause: MistakeCause | null) => void }) {
  return <OptionGroup label={label} value={value} options={CAUSES.map((one) => ({ value: one, label: causeName(one) }))} onChange={(cause) => onChange(cause === value ? null : cause)} />;
}
