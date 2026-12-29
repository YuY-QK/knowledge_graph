import type { Family, Graph, Kid, KidView } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { OptionGroup, Tabs } from '../../ui/index.ts';
import { waitingCount } from '../../usecases/family/explain.ts';
import type { Dispatch, ParentTab } from '../app/state.ts';
import { ContentTab, type ContentPart } from '../content/ContentTab.tsx';
import { Report } from '../report/Report.tsx';
import { Kids } from './Kids.tsx';
import { Mistakes } from './Mistakes.tsx';
import { SettingsTab } from './SettingsTab.tsx';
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

/** 所有孩子共用的标签页，不用选看哪个孩子 */
const SHARED: readonly ParentTab[] = ['content', 'settings'];

/** 家长模式的面板：先选看什么，再选看哪个孩子。切换孩子只在这一处 */
export function ParentPanel({ kid, family, graph, view, tab, mistakeFor, dispatch, card }: Props) {
  // 看过知识卡片回来，还在原来那一层
  const [part, setPart] = useState<ContentPart>('nodes');
  return (
    <div class="parent">
      <Tabs
        label="家长页面"
        value={tab}
        onChange={(next) => dispatch({ type: 'parentTab', tab: next })}
        tabs={[
          { value: 'report', label: '情况' },
          { value: 'todo', label: '待办' },
          { value: 'mistakes', label: '错题' },
          { value: 'content', label: '内容' },
          { value: 'kids', label: '孩子' },
          { value: 'settings', label: '设置' },
        ]}
      />
      {family.kids.length > 1 && (card || !SHARED.includes(tab)) && (
        <div class="which-kid">
          <OptionGroup
            label="看哪个孩子"
            value={kid.id}
            onChange={(id) => dispatch({ type: 'viewKid', kid: id })}
            options={family.kids.map((one) => {
              const count = waitingCount(one.id);
              return { value: one.id, label: one.name, mark: { count, label: `${count} 个讲解等你评价` } };
            })}
          />
        </div>
      )}
      {card ??
        {
          report: () => <Report key={kid.id} kid={kid} family={family} graph={graph} view={view} dispatch={dispatch} />,
          todo: () => <Todo key={kid.id} kid={kid} family={family} graph={graph} view={view} dispatch={dispatch} />,
          mistakes: () => <Mistakes key={`${kid.id}/${mistakeFor}`} kid={kid} family={family} graph={graph} view={view} preset={mistakeFor} dispatch={dispatch} />,
          content: () => <ContentTab kid={kid} family={family} graph={graph} part={part} onPart={setPart} dispatch={dispatch} />,
          kids: () => <Kids kid={kid} count={family.kids.length} dispatch={dispatch} />,
          settings: () => <SettingsTab family={family} dispatch={dispatch} />,
        }[tab]()}
    </div>
  );
}
