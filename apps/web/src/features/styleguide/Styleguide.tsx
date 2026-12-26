import nodes from '@kg/content/nodes.json';
import type { NodeDoc } from '@kg/core';
import { useState } from 'preact/hooks';
import {
  Bars, Button, Card, Checkbox, Choices, Dots, Field, Figure, IconButton, Mark, NodeChip, Notice, OptionGroup, PinPad, RichText, Sheet, StepRail, Steps, Tabs,
  Tag, TaskRow,
} from '../../ui/index.ts';
import './styleguide.css';

/** 直接用真正的组件展示样式，只在开发模式能打开 */
export function Styleguide() {
  const [young, setYoung] = useState(false);
  const [count, setCount] = useState<'3' | '5' | '8'>('3');
  const [checked, setChecked] = useState(true);
  const [sheet, setSheet] = useState<'open' | 'locked' | null>(null);

  const [picked, setPicked] = useState<number | null>(null);
  const [tab, setTab] = useState<'todo' | 'kids'>('todo');
  const [step, setStep] = useState('learn');
  const [pin, setPin] = useState('');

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
        <Button disabled>已布置做题</Button>
        <IconButton label="关闭">×</IconButton>
      </div>
      <Button wide>整行大按钮</Button>

      <h2>标签</h2>
      <div class="row">
        <Tag>做题</Tag>
        <Tag tone="explain">讲一讲</Tag>
        <Tag tone="placement">摸底</Tag>
        <Tag tone="off">未启用</Tag>
        <Mark>2</Mark>
        <Mark tone="explain">讲</Mark>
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
      <TaskRow kind="placement" title="做几道题，看看你会多少" done={false}>
        <Button>开始</Button>
      </TaskRow>

      <h2>做题选项和进度点</h2>
      <Dots total={4} results={['right', 'fixed', 'wrong']} current={3} />
      <Choices
        options={['14', '15', '16', '{7/12}'].map((value) => ({ value, correct: value === '15' }))}
        picked={picked}
        onPick={setPicked}
      />
      <Button variant="text" onClick={() => setPicked(null)}>重新选</Button>
      <Choices options={['是真分数，也是最简分数', '是假分数'].map((value, i) => ({ value, correct: i === 0 }))} picked={1} onPick={() => {}} />
      <p>摸底时不说对错，选了还能改：</p>
      <Choices options={['12', '14'].map((value, i) => ({ value, correct: i === 0 }))} picked={1} quiet onPick={() => {}} />

      <h2>标签页</h2>
      <Tabs label="家长页面" value={tab} onChange={setTab} tabs={[{ value: 'todo', label: '待办' }, { value: 'kids', label: '孩子' }]} />

      <h2>路线进度条</h2>
      <div style={{ padding: 'var(--s4)', background: 'var(--sky)' }}>
        <StepRail
          label="几步"
          steps={[
            { title: '复习旧星星', about: '3 颗快忘的', state: 'done', note: '做完了' },
            { title: '补错题', about: '通分', state: 'now', note: '现在做这一步' },
            { title: '学一颗新星', about: '约分', state: 'todo', note: '约 6 分钟' },
          ]}
        />
      </div>

      <h2>柱形图</h2>
      <Bars label="每天几道" hint="一共 21 道" bars={[['周一', 12], ['周二', 0], ['今天', 9]].map(([label, value]) => ({ label: String(label), value: Number(value), mark: String(value || '没学'), about: `${label}：${value} 道` }))} />

      <h2>步骤条</h2>
      <Steps
        label="步骤"
        value={step}
        onChange={setStep}
        steps={[{ value: 'learn', name: '学', about: '看懂', done: true }, { value: 'practice', name: '练', about: '做题' }, { value: 'mend', name: '补', about: '补漏', count: 2 }]}
      />

      <h2>列表卡片</h2>
      <Card title="通分">
        <p>变暗了 3 天</p>
        <Button variant="soft">布置做题</Button>
      </Card>

      <h2>密码键盘</h2>
      <PinPad filled={pin.length} length={4} onDigit={(d) => setPin((pin + d).slice(0, 4))} onDelete={() => setPin(pin.slice(0, -1))} />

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
