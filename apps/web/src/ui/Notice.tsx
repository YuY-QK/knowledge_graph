import type { ComponentChildren } from 'preact';

interface Props {
  tone?: 'normal' | 'good' | 'bad';
  title?: string;
  children?: ComponentChildren;
}

export function Notice({ tone = 'normal', title, children }: Props) {
  return (
    <div class={tone === 'normal' ? 'note' : `note ${tone}`} role="status">
      {title && <b>{title}</b>}
      {children}
    </div>
  );
}
