import { hasOpenTask, pickToday, type Family, type Graph, type Kid } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Checkbox, Notice, Sheet } from '../../ui/index.ts';
import { assign } from '../../usecases/family/parent.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { kidView } from '../../usecases/family/store.ts';
import { describeReason } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';

/** 最多列几个给家长挑 */
const MAX_LISTED = 10;

/** 一键布置：先替家长勾好，看一眼、改一改再布置 */
export function AssignToday({ kid, family, graph, onClose }: { kid: Kid; family: Family; graph: Graph; onClose: () => void }) {
  const titleOf = (id: string) => graph.byId.get(id)!.title;
  // 打开时就定下来：存好以后清单会变，不能在眼前跳
  const [{ list, assigned }] = useState(() => {
    const open = (id: string) => hasOpenTask(family, kid.id, id, 'quiz');
    const usable = kidView(kid).reviewList().filter(({ id }) => hasQuiz(graph.byId.get(id)!) && !open(id));
    const assigned = new Set(family.tasks.filter((task) => task.kid === kid.id && task.kind === 'quiz' && task.doneAt === null).map((task) => task.node)).size;
    return { list: usable.slice(0, MAX_LISTED), assigned };
  });
  const [picked, setPicked] = useState(() => new Set(pickToday(list, assigned)));
  const save = useSave();

  const toggle = (id: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  };
  const submit = async () => {
    const tasks = list.filter(({ id }) => picked.has(id)).map(({ id }) => ({ kid: kid.id, node: id, kind: 'quiz' as const }));
    if (await save.run(() => assign(...tasks))) onClose();
  };

  return (
    <Sheet title={`给${kid.name}布置今天的复习`} onClose={onClose}>
      <p class="muted">
        {assigned > 0 && `已经布置了 ${assigned} 个还没做。`}
        {picked.size === 0 ? '想再加就自己勾。' : '已经替你勾好最该先复习的，可以改。'}孩子点“今天的复习”，几个知识点混着做，每个两道题。
      </p>
      <ul class="pick-today">
        {list.map(({ id, reasons }) => (
          <li key={id}>
            <Checkbox
              checked={picked.has(id)}
              onChange={(on) => toggle(id, on)}
              label={
                <>
                  <b>{titleOf(id)}</b>
                  <small>{reasons.map((reason) => describeReason(reason, titleOf)).join('，')}</small>
                </>
              }
            />
          </li>
        ))}
      </ul>
      {list.length === 0 && <Notice>该复习的都布置了。</Notice>}
      <div class="sheet-foot">
        {save.error}
        <Button wide disabled={picked.size === 0 || save.busy} onClick={() => void submit()}>
          {picked.size === 0 ? '先勾一个' : `布置这 ${picked.size} 个`}
        </Button>
      </div>
    </Sheet>
  );
}
