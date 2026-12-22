import type { ComponentChildren } from 'preact';
import { Tag } from './Tag.tsx';

interface Props {
  kind: 'quiz' | 'explain';
  title: string;
  done: boolean;
  /** 没做完时右边的按钮，比如“开始”“撤回” */
  children?: ComponentChildren;
}

/** 任务条：孩子首页和家长待办共用 */
export function TaskRow({ kind, title, done, children }: Props) {
  return (
    <div class="task">
      <Tag tone={kind}>{kind === 'quiz' ? '做题' : '讲一讲'}</Tag>
      <b>{title}</b>
      {done ? <span class="ok">✓ 完成了</span> : children}
    </div>
  );
}
