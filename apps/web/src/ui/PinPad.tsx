import { Icon } from './Icon.tsx';

interface Props {
  /** 已经输了几位 */
  filled: number;
  length: number;
  disabled?: boolean;
  onDigit: (digit: string) => void;
  onDelete: () => void;
}

/** 密码键盘：上面是输了几位的圆点，下面是数字键 */
export function PinPad({ filled, length, disabled, onDigit, onDelete }: Props) {
  const key = (digit: string) => (
    <button type="button" key={digit} disabled={disabled} onClick={() => onDigit(digit)}>
      {digit}
    </button>
  );
  return (
    <div class="pin">
      <div class="pins" role="status" aria-label={`已输入 ${filled} 位`}>
        {Array.from({ length }, (_, i) => (
          <i key={i} class={i < filled ? 'on' : ''} />
        ))}
      </div>
      <div class="pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(key)}
        <span />
        {key('0')}
        <button type="button" disabled={disabled} aria-label="删掉一位" onClick={onDelete}>
          <Icon name="erase" />
        </button>
      </div>
    </div>
  );
}
