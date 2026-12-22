import type { Explanation, GraphNode } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Card, Checkbox, RichText, Tag } from '../../ui/index.ts';
import { review } from '../../usecases/family/explain.ts';
import { describeTime } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';

/** 一条等评价的讲解：看文字或听孩子当面讲，对照要点打勾 */
export function ReviewCard({ explanation, node }: { explanation: Explanation; node: GraphNode }) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const save = useSave();
  const points = [...new Set(node.keyPoints)];
  const finish = (clear: boolean) =>
    void save.run(() => review(explanation, { clear, checks: points.map((text) => ({ text, ok: ticked.has(text) })) }));
  const tick = (point: string, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(point);
    else next.delete(point);
    setTicked(next);
  };
  return (
    <Card title={node.title}>
      <p>
        {explanation.mode === 'talk' && <Tag>当面讲</Tag>} {describeTime(explanation.at)}交的
      </p>
      {explanation.mode === 'talk' ? (
        <div class="told">请孩子当面讲给你听，听完再评价。</div>
      ) : (
        <blockquote class="told">
          <RichText text={explanation.text} />
        </blockquote>
      )}
      {points.length > 0 && <p>讲到了哪些？只是帮你判断，不用全勾。</p>}
      {points.map((point) => (
        <Checkbox key={point} label={<RichText text={point} />} checked={ticked.has(point)} onChange={(on) => tick(point, on)} />
      ))}
      {save.error}
      <div class="row">
        <Button variant="star" disabled={save.busy} aria-label={`讲明白了，点亮：${node.title}`} onClick={() => finish(true)}>
          讲明白了，点亮
        </Button>
        <Button variant="soft" disabled={save.busy} aria-label={`再练练，重新布置：${node.title}`} onClick={() => finish(false)}>
          再练练，重新布置
        </Button>
      </div>
    </Card>
  );
}
