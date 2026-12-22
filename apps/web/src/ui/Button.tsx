import type { ButtonHTMLAttributes } from 'preact';

export type ButtonProps = Omit<ButtonHTMLAttributes, 'class' | 'className'> & {
  variant?: 'primary' | 'star' | 'soft' | 'danger' | 'text';
  /** 整行大按钮 */
  wide?: boolean;
};

export function Button({ variant = 'primary', wide = false, type = 'button', ...rest }: ButtonProps) {
  const names = ['btn', variant === 'primary' ? '' : variant, wide ? 'wide' : ''];
  return <button {...rest} type={type} class={names.filter(Boolean).join(' ')} />;
}
