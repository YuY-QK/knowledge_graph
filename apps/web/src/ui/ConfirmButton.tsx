import { useEffect, useState } from 'preact/hooks';
import { Button, type ButtonProps } from './Button.tsx';

type Props = Omit<ButtonProps, 'onClick'> & {
  /** 点过一次以后显示的字 */
  confirm: string;
  onConfirm: () => void;
};

/** 要点两次才生效的按钮，用在删除这类操作上。4 秒内没点第二次就恢复原样 */
export function ConfirmButton({ confirm, onConfirm, variant = 'soft', children, ...rest }: Props) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);
  return (
    <Button
      {...rest}
      {...(armed && { 'aria-label': confirm })}
      variant={armed ? 'danger' : variant}
      onClick={() => {
        setArmed(!armed);
        if (armed) onConfirm();
      }}
    >
      {armed ? confirm : children}
    </Button>
  );
}
