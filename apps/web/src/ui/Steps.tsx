import { Icon } from './Icon.tsx';

interface Step<T extends string> {
  value: T;
  /** 一个字 */
  name: string;
  /** 下面的小字，说清楚这一步做什么 */
  about: string;
  /** 做到了，打勾 */
  done?: boolean;
  /** 有几件事等着处理 */
  count?: number;
}

interface Props<T extends string> {
  label: string;
  steps: Step<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** 一件事分成的几步，按先后连成一串，点哪一步看哪一步 */
export function Steps<T extends string>({ label, steps, value, onChange }: Props<T>) {
  return (
    <div class="step-bar" role="tablist" aria-label={label}>
      {steps.map((step) => (
        <button type="button" role="tab" key={step.value} aria-selected={step.value === value} onClick={() => onChange(step.value)}>
          <b>{step.name}</b>
          <small>{step.about}</small>
          {step.done && (
            <i class="ok" role="img" aria-label="做到了">
              <Icon name="check" />
            </i>
          )}
          {step.count ? <i aria-label={`${step.count} 件`}>{step.count}</i> : null}
        </button>
      ))}
    </div>
  );
}
