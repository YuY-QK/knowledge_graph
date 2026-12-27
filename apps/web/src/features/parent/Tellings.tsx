import { pointsToFix, tellings, type Family, type Graph, type Kid, type TellingLevel } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Card, OptionGroup, RichText } from '../../ui/index.ts';
import type { Dispatch } from '../app/state.ts';
import { describeWhen, LEVEL_NAME } from '../common/describe.ts';
import { AssignButtons } from './AssignButtons.tsx';

const LEVELS: TellingLevel[] = ['weak', 'basic', 'fluent'];
/** 一次多列几个 */
const PAGE = 10;

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  dispatch: Dispatch;
}

/** 讲得怎么样：哪里薄弱，哪里熟练。按每个知识点最近一次评价算，一次都没评价过时不显示 */
export function Tellings({ kid, family, graph, dispatch }: Props) {
  const all = tellings(family, kid.id).filter(({ node }) => graph.byId.get(node)?.hidden === false);
  const of = (level: TellingLevel) => all.filter((one) => one.level === level);
  const [picked, setPicked] = useState<TellingLevel | null>(null);
  const [limit, setLimit] = useState(PAGE);
  if (all.length === 0) return null;
  // 没点过时，先看最薄弱的那一档
  const level = picked ?? LEVELS.find((one) => of(one).length > 0)!;
  const shown = of(level);
  return (
    <>
      <h3>讲得怎么样</h3>
      <OptionGroup
        label="看哪一档"
        value={level}
        onChange={(next) => {
          setPicked(next);
          setLimit(PAGE);
        }}
        options={LEVELS.map((one) => ({ value: one, label: `${LEVEL_NAME[one]} ${of(one).length}` }))}
      />
      {shown.length === 0 ? (
        <p class="muted">这一档还没有。</p>
      ) : (
        <div class="group tellings">
          {shown.slice(0, limit).map(({ node, last, times }) => {
            const points = pointsToFix(last.review!);
            return (
              <Card
                key={node}
                title={
                  <Button variant="text" onClick={() => dispatch({ type: 'openNode', node })}>
                    {graph.byId.get(node)!.title}
                  </Button>
                }
              >
                <div>
                  <p>
                    {describeWhen(last.review!.at, Date.now())}评价，一共讲过 {times} 次
                  </p>
                  {points.map(({ text, wrong }) => (
                    <p key={text} class={wrong ? 'bad' : undefined}>
                      {wrong ? '讲错了' : '没讲到'}：<RichText text={text} />
                    </p>
                  ))}
                </div>
                <AssignButtons kid={kid.id} node={graph.byId.get(node)!} family={family} kind="explain" />
              </Card>
            );
          })}
        </div>
      )}
      {shown.length > limit && (
        <Button variant="text" onClick={() => setLimit(limit + PAGE)}>
          再列 {Math.min(PAGE, shown.length - limit)} 个
        </Button>
      )}
    </>
  );
}
