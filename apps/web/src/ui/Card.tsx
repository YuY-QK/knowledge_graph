import type { ComponentChildren } from 'preact';

/** 列表卡片：标题、说明、操作 */
export function Card({ title, children }: { title: ComponentChildren; children?: ComponentChildren }) {
  return (
    <div class="card">
      <h4>{title}</h4>
      {children}
    </div>
  );
}
