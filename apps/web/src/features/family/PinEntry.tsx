import { useEffect, useRef, useState } from 'preact/hooks';
import { PinPad } from '../../ui/index.ts';
import { PIN_LENGTH } from '../../usecases/family/lock.ts';

interface Props {
  disabled: boolean;
  /** 输满 4 位。处理完清空，等着再输 */
  onFull: (pin: string) => Promise<void>;
  /** 现在输了几位 */
  onChange?: (length: number) => void;
}

/** 输 4 位数字：点键盘或用实体键盘 */
export function PinEntry({ disabled, onFull, onChange }: Props) {
  const [value, setValue] = useState('');
  const busy = useRef(false);
  const typed = useRef('');
  const gone = useRef(false);
  const show = (next: string) => {
    typed.current = next;
    setValue(next);
    onChange?.(next.length);
  };
  const digit = (key: string) => {
    if (busy.current || disabled || typed.current.length >= PIN_LENGTH) return;
    show(typed.current + key);
    if (typed.current.length < PIN_LENGTH) return;
    busy.current = true;
    void onFull(typed.current).finally(() => {
      busy.current = false;
      if (!gone.current) show('');
    });
  };
  const remove = () => {
    if (!busy.current) show(typed.current.slice(0, -1));
  };

  const handlers = useRef({ digit, remove });
  handlers.current = { digit, remove };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^\d$/.test(event.key)) handlers.current.digit(event.key);
      else if (event.key === 'Backspace') handlers.current.remove();
      else return;
      event.preventDefault();
    };
    addEventListener('keydown', press);
    return () => {
      gone.current = true;
      removeEventListener('keydown', press);
    };
  }, []);
  return <PinPad filled={value.length} length={PIN_LENGTH} disabled={disabled} onDigit={digit} onDelete={remove} />;
}
