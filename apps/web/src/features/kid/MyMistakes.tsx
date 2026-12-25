import type { Family, Graph, Kid, KidView, Mistake } from '@kg/core';
import { Button, Icon, Mark, StateIcon } from '../../ui/index.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import type { Dispatch } from '../app/state.ts';
import { bookName } from '../common/describe.ts';
import { startExplain } from '../explain/start.ts';
import { startQuiz } from '../quiz/start.ts';
import { MistakeText } from './MistakeText.tsx';

/** 一个知识点先摆出几道，其余的收着 */
const SHOWN = 2;
/** 订正过的最多列几道 */
const MAX_FIXED = 20;

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  /** 这个孩子的全部错题，旧的在前 */
  mistakes: readonly Mistake[];
  goTo: (node: string, step?: 'learn' | 'mend') => void;
  dispatch: Dispatch;
}

/** 错题：没订正的按知识点放在一起，再做几道都对就补上了 */
export function MyMistakes({ kid, family, graph, view, mistakes, goTo, dispatch }: Props) {
  const groups = new Map<string, Mistake[]>();
  const newest = [...mistakes].reverse();
  for (const one of newest) if (one.fixedAt === null) groups.set(one.node, [...(groups.get(one.node) ?? []), one]);
  const fixed = newest.filter((one) => one.fixedAt !== null).sort((a, b) => b.fixedAt! - a.fixedAt!);

  return (
    <div class="home-page" role="tabpanel" aria-label="错题">
      {groups.size === 0 ? (
        <section class="all-fixed">
          <StateIcon state="lit" />
          <b>没有要订正的错题，真棒！</b>
          <p>做题时没补上的，和家长记下的错题，都会放在这里。</p>
        </section>
      ) : (
        <p class="hint">再做几道同类的，全做对就补上了。</p>
      )}
      {[...groups].map(([id, list]) => {
        const node = graph.byId.get(id)!;
        return (
          <section class="wrong-card" key={id} aria-label={node.title}>
            <button type="button" class="wrong-top" aria-label={`${node.title}，${list.length} 道错题，在星图上找到它`} onClick={() => goTo(id, 'mend')}>
              <StateIcon state={view.star(id).state} />
              <span>
                <b>{node.title}</b>
                <small>{bookName(node.book)}</small>
              </span>
              <Mark>{list.length}</Mark>
              <Icon name="go" />
            </button>
            {list.slice(0, SHOWN).map((one) => (
              <MistakeText key={one.id} mistake={one} />
            ))}
            {list.length > SHOWN && (
              <details>
                <summary>还有 {list.length - SHOWN} 道</summary>
                {list.slice(SHOWN).map((one) => (
                  <MistakeText key={one.id} mistake={one} />
                ))}
              </details>
            )}
            <div class="pair">
              {hasQuiz(node) ? (
                <Button variant="star" onClick={() => startQuiz(dispatch, kid, family, node)}>
                  再做几道
                </Button>
              ) : (
                <Button variant="star" onClick={() => startExplain(dispatch, kid, node)}>
                  去讲一讲
                </Button>
              )}
              <Button variant="soft" onClick={() => goTo(id, 'learn')}>
                先看讲解
              </Button>
            </div>
          </section>
        );
      })}
      {fixed.length > 0 && (
        <details class="fixed">
          <summary>
            <Icon name="check" />
            已经补上的 {fixed.length} 道
          </summary>
          {fixed.slice(0, MAX_FIXED).map((one) => (
            <div key={one.id}>
              <Button variant="text" onClick={() => goTo(one.node)}>
                {graph.byId.get(one.node)!.title}
              </Button>
              <MistakeText mistake={one} />
            </div>
          ))}
          {fixed.length > MAX_FIXED && <p class="hint">只列最近的 {MAX_FIXED} 道</p>}
        </details>
      )}
    </div>
  );
}
