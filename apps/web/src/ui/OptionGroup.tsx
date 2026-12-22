export interface Option<T extends string> {
  value: T;
  label: string;
  /** 色块，传设计变量，如 var(--primary) */
  swatch?: string;
}

interface Props<T extends string> {
  label: string;
  options: Option<T>[];
  value: T;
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
        </button>
      ))}
    </div>
  );
}
