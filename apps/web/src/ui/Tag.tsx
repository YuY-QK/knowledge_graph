import type { ComponentChildren } from 'preact';

export function Tag({ tone = 'quiz', children }: { tone?: 'quiz' | 'explain' | 'placement' | 'prep' | 'off'; children: ComponentChildren }) {
  return <span class={tone === 'quiz' ? 'tag' : `tag ${tone}`}>{children}</span>;
}
