import type { Family, Graph, GraphNode, Kid, KidView } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Button, Figure, NodeChip, RichText } from '../../ui/index.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { bookName, describeStar, SOURCE_NAME } from '../common/describe.ts';
import { startQuiz } from '../quiz/start.ts';
import { Roots } from './Roots.tsx';
import './kid.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  node: GraphNode;
  showRoots: boolean;
  dispatch: Dispatch;
  /** 传了就替换掉孩子的操作按钮，并且不显示“听一听”，家长模式用 */
  actions?: ComponentChildren;
  rootActions?: (node: string) => ComponentChildren;
}

export function NodeCard({ kid, family, graph, view, node, showRoots, dispatch, actions, rootActions }: Props) {
  const star = view.star(node.id);
  const status = describeStar(star, { canQuiz: hasQuiz(node), pass: family.rules.pass, mistakes: view.openMistakes(node.id) });
  const mistakes = family.mistakes.filter((m) => m.kid === kid.id && m.node === node.id && m.fixedAt === null).reverse();
  const open = (id: string) => dispatch({ type: 'openNode', node: id });
  const before = node.requires.filter((id) => view.visible.includes(id));
  const after = view.visible.filter((id) => graph.byId.get(id)!.requires.includes(node.id));
  const heading = useRef<HTMLHeadingElement>(null);

  // 从卡片里跳到别的知识点时，回到卡片开头
  useEffect(() => {
    heading.current!.closest('.panel')?.scrollTo(0, 0);
    return stopSpeaking;
  }, []);

  const readAloud = () =>
    speak([node.title, status, node.summary, node.example && `例子：${node.example}`, ...node.keyPoints].filter(Boolean).join('。'));

  const chips = (title: string, ids: string[]) =>
    ids.length > 0 && (
      <section>
        <h3>{title}</h3>
        <div class="chips">
          {ids.map((id) => (
            <NodeChip key={id} state={view.star(id).state} label={graph.byId.get(id)!.title} onClick={() => open(id)} />
          ))}
        </div>
      </section>
    );

  return (
    <article class="node-card">
      <Button variant="text" onClick={() => dispatch({ type: 'goHome' })}>
        ‹ 返回
      </Button>
      <h2 ref={heading}>{node.title}</h2>
      <p class="book">{bookName(node.book)}</p>
      <p class={`status ${star.state}`}>{status}</p>
      {actions === undefined && kid.grade <= 2 && speechSupported() && (
        <Button variant="soft" onClick={readAloud}>
          听一听
        </Button>
      )}
      {node.summary && (
        <p class="summary">
          <RichText text={node.summary} />
        </p>
      )}
      {node.visual && <Figure spec={node.visual} />}
      {node.example && (
        <section class="example">
          <h3>例子</h3>
          <p>
            <RichText text={node.example} />
          </p>
        </section>
      )}
      {node.keyPoints.length > 0 && (
        <section>
          <h3>记住这几点</h3>
          <ul>
            {node.keyPoints.map((point) => (
              <li key={point}>
                <RichText text={point} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {chips('学它之前要先会', before)}
      {chips('学会它，就可以去学', after)}
      {mistakes.length > 0 && (
        <section>
          <h3>这里有 {mistakes.length} 道错题</h3>
          <ul class="mistakes">
            {mistakes.map((mistake) => (
              <li key={mistake.id}>
                <RichText text={mistake.text || '（没写说明）'} />
                <span class="source"> · {SOURCE_NAME[mistake.source]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div class="actions">
        {actions ??
          (star.state === 'unlearned' ? (
            <p>还没学到这里。等学到了，再来点亮它。</p>
          ) : (
            <>
              {hasQuiz(node) && (
                <Button variant="star" wide onClick={() => startQuiz(dispatch, kid, family, node)}>
                  做题
                </Button>
              )}
              <Button variant="soft" wide aria-expanded={showRoots} onClick={() => dispatch({ type: 'toggleRoots', node: node.id })}>
                {showRoots ? '收起根源' : '找找根源'}
              </Button>
            </>
          ))}
      </div>
      {showRoots && <Roots node={node.id} graph={graph} view={view} onOpen={open} {...(rootActions && { actions: rootActions })} />}
    </article>
  );
}
