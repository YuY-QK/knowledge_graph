import { MAX_KIDS, scopeGrade, SUBJECTS, type Kid } from '@kg/core';
import { Button, Card, Icon, STATE_LABEL, type StateName } from '../../ui/index.ts';
import { kidView, scoped } from '../../usecases/family/store.ts';
import type { Dispatch, Overlay } from '../app/state.ts';
import { gradeName } from '../common/describe.ts';

const ORDER: StateName[] = ['lit', 'ready', 'dim', 'unlearned'];

interface Props {
  /** 上面选中的孩子，只显示他 */
  kid: Kid;
  /** 一共几个孩子 */
  count: number;
  dispatch: Dispatch;
}

/** 家长 · 孩子：每一科分开列，和正在看哪一科没有关系 */
export function Kids({ kid, count, dispatch }: Props) {
  const open = (overlay: Exclude<Overlay, { type: 'none' }>) => dispatch({ type: 'openOverlay', overlay });
  return (
    <>
      <div class="kid-cards">
        <div class="card kid-name">
          <div>
            <h4>{kid.name}</h4>
            <p>{gradeName(kid.grade)}</p>
          </div>
          <Button variant="soft" onClick={() => open({ type: 'kidProfile', kid: kid.id })}>
            改昵称和年级
          </Button>
        </div>
        {SUBJECTS.map(({ id: subject, name }) => {
          const view = kidView(kid, subject);
          // 这一科还没有他这个年级的内容
          if (view.visible.length === 0) return null;
          const shown = scopeGrade(scoped(subject).graph, kid.grade);
          return (
            <Card key={subject} title={name}>
              <p>
                {ORDER.map((state) => `${STATE_LABEL[state]} ${view.visible.filter((id) => view.star(id).state === state).length}`).join(' · ')}
                {shown !== kid.grade && `。${gradeName(kid.grade)}的知识点还没加进来，先显示到${gradeName(shown)}。`}
              </p>
              <div class="row">
                <Button variant="soft" aria-label={`学到哪了：${name}`} onClick={() => open({ type: 'learned', kid: kid.id, guess: false, subject })}>
                  学到哪了
                </Button>
                <Button variant="soft" aria-label={`摸底：${name}`} onClick={() => open({ type: 'placement', kid: kid.id, subject })}>
                  摸底
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
      <div class="kid-foot">
        {count < MAX_KIDS ? (
          <Button variant="text" onClick={() => open({ type: 'kidProfile' })}>
            <Icon name="plus" />
            添加孩子
          </Button>
        ) : (
          <p class="muted">最多添加 {MAX_KIDS} 个孩子。</p>
        )}
        {count > 1 && (
          <Button variant="text" onClick={() => open({ type: 'erase', kid: kid.id })}>
            删除{kid.name}
          </Button>
        )}
      </div>
    </>
  );
}
