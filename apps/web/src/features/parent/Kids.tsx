import { MAX_KIDS, scopeGrade, type Family, type Graph, type Kid } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Card, Notice, OptionGroup, STATE_LABEL, type StateName } from '../../ui/index.ts';
import { kidView } from '../../usecases/family/store.ts';
import { speechSupported } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { gradeName } from '../common/describe.ts';
import { changeSettings, settings } from '../common/settings.ts';
import { useSave } from '../common/useSave.tsx';

const ORDER: StateName[] = ['lit', 'ready', 'dim', 'unlearned'];

function counts(kid: Kid): string {
  const view = kidView(kid);
  return ORDER.map((state) => `${STATE_LABEL[state]} ${view.visible.filter((id) => view.star(id).state === state).length}`).join(' · ');
}

export function Kids({ family, graph, dispatch }: { family: Family; graph: Graph; dispatch: Dispatch }) {
  const open = (overlay: Parameters<typeof openOverlay>[0]) => dispatch(openOverlay(overlay));
  return (
    <>
      <h3>孩子</h3>
      <div>
        {family.kids.map((kid) => {
          const shown = scopeGrade(graph, kid.grade);
          return (
            <Card key={kid.id} title={kid.name}>
              <p>
                {gradeName(kid.grade)} · {counts(kid)}
                {shown !== kid.grade && `。${gradeName(kid.grade)}的知识点还没加进来，先显示到${gradeName(shown)}。`}
              </p>
              <div class="row">
                <Button variant="soft" aria-label={`改昵称和年级：${kid.name}`} onClick={() => open({ type: 'kidProfile', kid: kid.id })}>
                  改昵称和年级
                </Button>
                <Button variant="soft" aria-label={`学到哪了：${kid.name}`} onClick={() => open({ type: 'learned', kid: kid.id, guess: false })}>
                  学到哪了
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
      {family.kids.length < MAX_KIDS ? (
        <Button wide onClick={() => open({ type: 'kidProfile' })}>
          添加孩子
        </Button>
      ) : (
        <p class="muted">最多添加 {MAX_KIDS} 个孩子。</p>
      )}
      <Device />
    </>
  );
}

const openOverlay = (overlay: { type: 'kidProfile'; kid?: string } | { type: 'learned'; kid: string; guess: boolean }) =>
  ({ type: 'openOverlay', overlay }) as const;

function Device() {
  const [autoRead, setAutoRead] = useState(settings().autoRead);
  const save = useSave();
  const change = async (value: 'on' | 'off') => {
    if (await save.run(() => changeSettings({ autoRead: value === 'on' }))) setAutoRead(value === 'on');
  };
  return (
    <>
      <h3>这台设备</h3>
      <p class="label">一、二年级自动读题</p>
      <OptionGroup
        label="一、二年级自动读题"
        value={autoRead ? 'on' : 'off'}
        onChange={(value) => void change(value)}
        options={[
          { value: 'on', label: '开' },
          { value: 'off', label: '关' },
        ]}
      />
      {!speechSupported() && <p class="muted">这台设备没有朗读声音，读题按钮不会显示。</p>}
      {save.error}
      <Notice>数据只存在这台设备上，试用阶段随时可能清空，请不要存舍不得丢的内容</Notice>
      <a class="small-link" href="#/check">
        设备测试
      </a>
    </>
  );
}
