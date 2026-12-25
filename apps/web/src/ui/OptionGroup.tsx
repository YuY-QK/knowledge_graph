import { Mark } from './Mark.tsx';

export interface Option<T extends string> {
  value: T;
  label: string;
  /** 色块，传设计变量，如 var(--primary) */
  swatch?: string;
  /** 后面的小圆标，比如有几个等评价；label 里要说清楚是什么 */
  mark?: { count: number; label: string };
}

interface Props<T extends string> {
  label: string;
  options: Option<T>[];
  /** null 是一个都没选 */
  value: T | null;
  onChange: (value: T) => void;
}

export function OptionGroup<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div class="opts" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.swatch && <i style={{ background: option.swatch }} aria-hidden="true" />}
          {option.label}
          {option.mark && option.mark.count > 0 && (
            <>
              <Mark tone="explain">{option.mark.count}</Mark>
              <span class="sr">，{option.mark.label}</span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}
