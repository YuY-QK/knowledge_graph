import { MAX_KIDS, scopeGrade, type Family, type Graph, type Kid } from '@kg/core';
import { Button, Card, STATE_LABEL, type StateName } from '../../ui/index.ts';
import { kidView } from '../../usecases/family/store.ts';
import type { Dispatch, Overlay } from '../app/state.ts';
import { gradeName } from '../common/describe.ts';

const ORDER: StateName[] = ['lit', 'ready', 'dim', 'unlearned'];

function counts(kid: Kid): string {
  const view = kidView(kid);
  return ORDER.map((state) => `${STATE_LABEL[state]} ${view.visible.filter((id) => view.star(id).state === state).length}`).join(' · ');
}

export function Kids({ family, graph, dispatch }: { family: Family; graph: Graph; dispatch: Dispatch }) {
  const open = (overlay: Exclude<Overlay, { type: 'none' }>) => dispatch({ type: 'openOverlay', overlay });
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
              <div class="row kid-actions">
                <Button variant="soft" aria-label={`改昵称和年级：${kid.name}`} onClick={() => open({ type: 'kidProfile', kid: kid.id })}>
                  改昵称和年级
                </Button>
                <Button variant="soft" aria-label={`学到哪了：${kid.name}`} onClick={() => open({ type: 'learned', kid: kid.id, guess: false })}>
                  学到哪了
                </Button>
                <Button variant="soft" aria-label={`摸底：${kid.name}`} onClick={() => open({ type: 'placement', kid: kid.id })}>
                  摸底
                </Button>
                {family.kids.length > 1 && (
                  <Button variant="soft" aria-label={`删除：${kid.name}`} onClick={() => open({ type: 'erase', kid: kid.id })}>
                    删除
                  </Button>
                )}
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
    </>
  );
}
