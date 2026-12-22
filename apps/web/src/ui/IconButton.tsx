import type { ComponentChildren } from 'preact';

interface Props {
  /** 给读屏软件用的文字说明，必填 */
  label: string;
  onClick?: () => void;
  children: ComponentChildren;
}

export function IconButton({ label, onClick, children }: Props) {
  return (
    <button type="button" class="icon" aria-label={label} title={label} onClick={onClick}>
      <span aria-hidden="true">{children}</span>
    </button>
  );
}
