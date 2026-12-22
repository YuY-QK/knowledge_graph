import { useRef } from 'preact/hooks';
import { Button } from '../../ui/index.ts';

interface Props {
  label: string;
  accept: string;
  variant?: 'primary' | 'soft';
  disabled?: boolean;
  onPick: (file: File) => void;
}

/** 选文件的按钮 */
export function FileButton({ label, accept, variant = 'primary', disabled = false, onPick }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant={variant} disabled={disabled} onClick={() => input.current!.click()}>
        {label}
      </Button>
      <input
        ref={input}
        hidden
        type="file"
        accept={accept}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          // 清掉，改好以后再选同一个文件也有反应
          event.currentTarget.value = '';
          if (file) onPick(file);
        }}
      />
    </>
  );
}
