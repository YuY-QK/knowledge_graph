import type { Family, Graph, Kid, KidView } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { OptionGroup, Tabs } from '../../ui/index.ts';
import { waitingFor } from '../../usecases/family/explain.ts';
import type { Dispatch, ParentTab } from '../app/state.ts';
import { Kids } from './Kids.tsx';
import { Mistakes } from './Mistakes.tsx';
import { Todo } from './Todo.tsx';
import './parent.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  tab: ParentTab;
  /** 记错题时先选好的知识点 */
  mistakeFor: string | null;
  dispatch: Dispatch;
  /** 打开着的知识卡片；没有就显示当前标签页 */
  card: ComponentChildren;
}

/** 家长模式的面板：上面选看哪个孩子和标签页 */
export function ParentPanel({ kid, family, graph, view, tab, mistakeFor, dispatch, card }: Props) {
  return (
    <div class="parent">
      <OptionGroup
        label="看哪个孩子"
        value={kid.id}
        onChange={(id) => dispatch({ type: 'viewKid', kid: id })}
        options={family.kids.map((one) => {
          const count = waitingFor(family, graph, one.id).length;
          return { value: one.id, label: one.name, mark: { count, label: `${count} 个讲解等你评价` } };
        })}
      />
      <Tabs
        label="家长页面"
        value={tab}
        onChange={(next) => dispatch({ type: 'parentTab', tab: next })}
        tabs={[
          { value: 'todo', label: '待办' },
          { value: 'mistakes', label: '错题' },
          { value: 'kids', label: '孩子' },
        ]}
      />
      {card ??
        (tab === 'todo' ? (
          <Todo key={kid.id} kid={kid} family={family} graph={graph} view={view} dispatch={dispatch} />
        ) : tab === 'mistakes' ? (
          <Mistakes key={kid.id} kid={kid} family={family} graph={graph} view={view} preset={mistakeFor} dispatch={dispatch} />
        ) : (
          <Kids family={family} graph={graph} dispatch={dispatch} />
        ))}
    </div>
  );
}
