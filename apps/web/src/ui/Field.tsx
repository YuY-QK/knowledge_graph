import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';

/** 交给输入控件的属性，让名字和出错说明能对上 */
export interface FieldControl {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
}

interface Props {
  label: string;
  /** 出错时说明怎么改 */
  error?: string;
  /** 返回 input、textarea 或 select */
  children: (control: FieldControl) => ComponentChildren;
}

export function Field({ label, error, children }: Props) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div class={error ? 'field err' : 'field'}>
      <label for={id}>{label}</label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? errorId : undefined })}
      {error && <span id={errorId}>{error}</span>}
    </div>
  );
}
