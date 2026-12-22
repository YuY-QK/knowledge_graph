import nodes from '@kg/content/nodes.json';
import type { NodeDoc } from '@kg/core';
import { useState } from 'preact/hooks';
import {
  Button, Checkbox, Field, Figure, IconButton, NodeChip, Notice, OptionGroup, RichText, Sheet, StatBar, Tag, TaskRow,
} from '../../ui/index.ts';
import './styleguide.css';

/** 直接用真正的组件展示样式，只在开发模式能打开 */
export function Styleguide() {
  const [young, setYoung] = useState(false);
  const [count, setCount] = useState<'3' | '5' | '8'>('3');
  const [checked, setChecked] = useState(true);
  const [sheet, setSheet] = useState<'open' | 'locked' | null>(null);

  const toggleYoung = (on: boolean) => {
    setYoung(on);
    document.documentElement.classList.toggle('young', on);
  };

  return (
    <main class="guide">
      <h1>组件样式</h1>
      <Checkbox label="一、二年级大字" checked={young} onChange={toggleYoung} />

      <h2>按钮</h2>
      <div class="row">
        <Button>开始</Button>
        <Button variant="star">讲明白了，点亮</Button>
        <Button variant="soft">布置做题</Button>
        <Button variant="text">编辑</Button>
        <Button variant="danger">删除</Button>
        <Button disabled>已布置</Button>
        <IconButton label="关闭">×</IconButton>
      </div>
      <Button wide>整行大按钮</Button>

      <h2>标签</h2>
      <div class="row">
        <Tag>做题</Tag>
        <Tag tone="explain">讲一讲</Tag>
        <Tag tone="off">未启用</Tag>
      </div>

      <h2>提示</h2>
      <Notice>联网后会交给家长，现在先存在这台 iPad 上。</Notice>
      <Notice tone="good" title="答对了！">9 差 1 就是 10。</Notice>
      <Notice tone="bad" title="正确答案是 15">8 差 2 才凑成 10，要从 7 里拿出 2。</Notice>

      <h2>输入框</h2>
      <Field label="名字">{(control) => <input {...control} defaultValue="9加几" />}</Field>
      <Field label="昵称" error="先写个昵称吧">{(control) => <input {...control} />}</Field>
      <Field label="说明">{(control) => <textarea {...control} rows={3} />}</Field>
      <Field label="年级">
        {(control) => (
          <select {...control}>
            <option>一年级</option>
            <option>二年级</option>
          </select>
        )}
      </Field>
      <Field label="选文件">{(control) => <input {...control} type="file" />}</Field>

      <h2>单选组</h2>
      <OptionGroup
        label="每次几道"
        value={count}
        onChange={setCount}
        options={[
          { value: '3', label: '3 道' },
          { value: '5', label: '5 道' },
          { value: '8', label: '8 道' },
        ]}
      />

      <h2>勾选</h2>
      <Checkbox label="先通分，再加减" checked={checked} onChange={setChecked} />
      <Checkbox label="不可用" checked={false} onChange={() => {}} disabled />

      <h2>分数</h2>
      <p>
        <RichText text={'{1/2} + {1/3} = {?/6}\n换行保留'} />
      </p>

      <h2>知识点标签</h2>
      <div class="row">
        <NodeChip state="lit" label="约分" onClick={() => {}} />
        <NodeChip state="dim" label="通分" onClick={() => {}} />
        <NodeChip state="ready" label="同分母分数加减法" onClick={() => {}} />
        <NodeChip state="unlearned" label="混合运算" onClick={() => {}} />
      </div>

      <h2>任务条</h2>
      <TaskRow kind="quiz" title="最小公倍数" done={false}>
        <Button>开始</Button>
      </TaskRow>
      <TaskRow kind="explain" title="真分数和假分数" done />

      <h2>统计条</h2>
      <StatBar
        segments={[
          { label: '亮着', count: 9, color: 'var(--star)' },
          { label: '待点亮', count: 3, color: 'var(--primary)' },
          { label: '变暗', count: 4, color: 'var(--muted)' },
          { label: '没学', count: 4, color: 'var(--field-line)' },
        ]}
      />

      <h2>插图</h2>
      <div class="figures">
        {(nodes as NodeDoc[]).map(
          (node) =>
            node.visual && (
              <figure key={node.id}>
                <figcaption>{node.title}</figcaption>
                <Figure spec={node.visual} />
              </figure>
            ),
        )}
        <figure>
          <figcaption>画不出来时</figcaption>
          <Figure spec={{ type: 'none' }} />
        </figure>
      </div>

      <h2>弹层</h2>
      <div class="row">
        <Button variant="soft" onClick={() => setSheet('open')}>打开弹层</Button>
        <Button variant="soft" onClick={() => setSheet('locked')}>打开点外面不关的弹层</Button>
      </div>
      {sheet && (
        <Sheet
          title={sheet === 'locked' ? '点外面不关' : '弹层'}
          closeOnBackdrop={sheet !== 'locked'}
          onClose={() => setSheet(null)}
        >
          <p>按 Esc 或右上角的按钮可以关掉。</p>
          <Field label="输入家长密码确认">{(control) => <input {...control} type="password" autocomplete="off" />}</Field>
          <Button onClick={() => setSheet(null)}>知道了</Button>
        </Sheet>
      )}
    </main>
  );
}
