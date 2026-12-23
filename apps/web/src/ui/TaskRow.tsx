import type { ComponentChildren } from 'preact';
import { Tag } from './Tag.tsx';

interface Props {
  kind: 'quiz' | 'explain' | 'placement';
  title: string;
  done: boolean;
  /** 没做完时右边的按钮，比如“开始”“撤回” */
  children?: ComponentChildren;
}

const NAME: Record<Props['kind'], string> = { quiz: '做题', explain: '讲一讲', placement: '摸底' };

/** 任务条：孩子首页和家长待办共用 */
export function TaskRow({ kind, title, done, children }: Props) {
  return (
    <div class="task">
      <Tag tone={kind}>{NAME[kind]}</Tag>
      <b>{title}</b>
      {done ? <span class="ok">✓ 完成了</span> : children}
    </div>
  );
}
