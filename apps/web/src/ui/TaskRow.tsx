import type { ComponentChildren, VNode } from 'preact';
import { Tag } from './Tag.tsx';

type Kind = 'quiz' | 'explain' | 'placement' | 'prep';

interface Props {
  /** 前面的标签；也可以放别的，比如星星的样子 */
  kind: Kind | VNode;
  title: string;
  /** 名字下面的一行小字 */
  note?: string;
  done: boolean;
  /** 没做完时右边的按钮，比如“开始”“撤回” */
  children?: ComponentChildren;
}

const NAME: Record<Kind, string> = { quiz: '做题', explain: '讲一讲', placement: '摸底', prep: '预习' };

/** 任务条：孩子首页和家长待办共用 */
export function TaskRow({ kind, title, note, done, children }: Props) {
  return (
    <div class="task">
      {typeof kind === 'string' ? <Tag tone={kind}>{NAME[kind]}</Tag> : kind}
      <div class="task-name">
        <b>{title}</b>
        {note && <small>{note}</small>}
      </div>
      {done ? <span class="ok">✓ 完成了</span> : children}
    </div>
  );
}
