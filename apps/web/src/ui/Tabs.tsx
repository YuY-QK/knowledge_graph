import { Mark } from './Mark.tsx';

interface Props<T extends string> {
  label: string;
  /** count 是有几件事等着，about 说清楚是什么 */
  tabs: { value: T; label: string; count?: number; about?: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function Tabs<T extends string>({ label, tabs, value, onChange }: Props<T>) {
  return (
    <div class="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button type="button" role="tab" key={tab.value} aria-selected={tab.value === value} onClick={() => onChange(tab.value)}>
          {tab.label}
          {tab.count ? (
            <>
              <Mark>{tab.count}</Mark>
              <span class="sr">，{tab.count} {tab.about}</span>
            </>
          ) : null}
        </button>
      ))}
    </div>
  );
}
