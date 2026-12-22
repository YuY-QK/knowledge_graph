import type { ComponentChildren } from 'preact';

export function Tag({ tone = 'quiz', children }: { tone?: 'quiz' | 'explain' | 'off'; children: ComponentChildren }) {
  return <span class={tone === 'quiz' ? 'tag' : `tag ${tone}`}>{children}</span>;
}
