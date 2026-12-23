import type { ComponentChildren } from 'preact';

/** 小圆标：错题数，或者“讲”（有讲解等家长评价），和星图上的一致 */
export function Mark({ tone = 'mistake', children }: { tone?: 'mistake' | 'explain'; children: ComponentChildren }) {
  return (
    <span class={tone === 'explain' ? 'mark explain' : 'mark'} aria-hidden="true">
      {children}
    </span>
  );
}
