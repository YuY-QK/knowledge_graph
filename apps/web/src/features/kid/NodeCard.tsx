import { bookOrder, waitingExplanations, type Family, type Graph, type GraphNode, type Kid, type KidView } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Button, ConfirmButton, Figure, Icon, NodeChip, RichText } from '../../ui/index.ts';
import { findLab } from '../../usecases/content/labs.ts';
import { disconnect, dropNote } from '../../usecases/family/parent.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { bookName, describeStar, LINK_NAME, SOURCE_NAME, waitingLabel } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import { startExplain } from '../explain/start.ts';
import { startQuiz } from '../quiz/start.ts';
import { Roots } from './Roots.tsx';
import './kid.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  /** 星图上画着的知识点；前置和后续只列这些 */
  shown: readonly string[];
  /** 同一册里下一颗要点亮的 */
  next: GraphNode | undefined;
  node: GraphNode;
  showRoots: boolean;
  dispatch: Dispatch;
  /** 传了就替换掉孩子的操作按钮，并且不显示“听一听”，家长模式用 */
  actions?: ComponentChildren;
  rootActions?: (node: string) => ComponentChildren;
}

/** 补充里 https 开头的网址可以点开 */
function LinkedText({ text }: { text: string }) {
  return (
    <span class="rich">
      {text.split(/(https:\/\/[^\s，。；）]+)/).map((part, i) =>
        i % 2 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </span>
  );
}

export function NodeCard({ kid, family, graph, view, shown, next, node, showRoots, dispatch, actions, rootActions }: Props) {
  const star = view.star(node.id);
  const status = describeStar(star, { canQuiz: hasQuiz(node), pass: family.rules.pass, mistakes: view.openMistakes(node.id) });
  const mistakes = family.mistakes.filter((m) => m.kid === kid.id && m.node === node.id && m.fixedAt === null).reverse();
  const waiting = waitingExplanations(family, kid.id).find((one) => one.node === node.id);
  const open = (id: string) => dispatch({ type: 'openNode', node: id });
  const before = node.requires.filter((id) => shown.includes(id));
  const after = shown.filter((id) => graph.byId.get(id)!.requires.includes(node.id));
  const related = family.links.flatMap((link) => {
    const other = link.from === node.id ? link.to : link.to === node.id ? link.from : null;
    return other !== null && graph.byId.get(other)?.hidden === false ? [{ link, other }] : [];
  });
  const lab = findLab(node.lab);
  const notes = family.notes.filter((note) => note.node === node.id);
  const editing = useSave();
  const heading = useRef<HTMLHeadingElement>(null);

  // 从卡片里跳到别的知识点时，回到卡片开头
  useEffect(() => {
    heading.current!.closest('.panel')?.scrollTo(0, 0);
    // 点亮以后也回到开头，看得到状态变了
  }, [star.state]);
  useEffect(() => stopSpeaking, []);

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

  /** 讲过的先等家长评价，不重复交 */
  const explain = (variant: 'star' | 'soft') => (
    <Button variant={variant} wide disabled={waiting !== undefined} onClick={() => startExplain(dispatch, kid, node)}>
      {waiting ? waitingLabel(waiting.way) : '讲一讲'}
    </Button>
  );

  /** 一直贴在面板底部：这一刻最该做的事 */
  const main = () => {
    const quiz = (label: string, variant: 'star' | 'soft') => (
      <div class="pair">
        <Button variant={variant} wide onClick={() => startQuiz(dispatch, kid, family, node)}>
          {label}
        </Button>
        {explain('soft')}
      </div>
    );
    if (!hasQuiz(node)) return explain(star.state === 'lit' ? 'soft' : 'star');
    if (star.state === 'unlearned') return quiz('我学会了，来点亮', 'star');
    if (star.state === 'ready') return quiz('做题，点亮它', 'star');
    if (star.state === 'dim') return quiz('做题，重新点亮', 'star');
    return (
      <>
        {next && (
          <Button variant="star" wide onClick={() => dispatch({ type: 'openNode', node: next.id, book: bookOrder(next.book) })}>
            下一颗：{next.title}
          </Button>
        )}
        {quiz('再练一次', 'soft')}
      </>
    );
  };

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
          <Icon name="sound" />
          听一听
        </Button>
      )}
      {node.summary && (
        <p class="summary">
          <RichText text={node.summary} />
        </p>
      )}
      {node.visual && <Figure spec={node.visual} />}
      {lab && (
        <Button variant="soft" onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'lab', lab: lab.id } })}>
          <Icon name="hand" />
          动手看看
        </Button>
      )}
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
      {related.length > 0 && (
        <section>
          <h3>有关系的知识点</h3>
          <div class="links">
            {related.map(({ link, other }) => (
              <div key={link.id}>
                <span>{LINK_NAME[link.kind]}</span>
                <NodeChip
                  state={view.star(other).state}
                  label={graph.byId.get(other)!.title}
                  onClick={() => dispatch({ type: 'openNode', node: other, book: bookOrder(graph.byId.get(other)!.book) })}
                />
                {actions !== undefined && (
                  <ConfirmButton aria-label={`断开：${graph.byId.get(other)!.title}`} confirm="再点一次就断开" disabled={editing.busy} onConfirm={() => void editing.run(() => disconnect(link))}>
                    断开
                  </ConfirmButton>
                )}
                {link.text && <p>{link.text}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
      {notes.length > 0 && (
        <section>
          <h3>补充</h3>
          <ul class="notes">
            {notes.map((note) => (
              <li key={note.id}>
                <LinkedText text={note.text} />
                {actions !== undefined && (
                  <div>
                    <ConfirmButton variant="text" confirm="再点一次就删除" disabled={editing.busy} onConfirm={() => void editing.run(() => dropNote(note.id))}>
                      删除这条补充
                    </ConfirmButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {editing.error}
      {actions === undefined && star.state !== 'unlearned' && (
        <div class="actions">
          <Button variant="soft" wide aria-expanded={showRoots} onClick={() => dispatch({ type: 'toggleRoots', node: node.id })}>
            {showRoots ? '收起根源' : '找找根源'}
          </Button>
        </div>
      )}
      {actions !== undefined && <div class="actions pairs">{actions}</div>}
      {showRoots && <Roots node={node.id} graph={graph} view={view} onOpen={open} {...(rootActions && { actions: rootActions })} />}
      {actions === undefined && <div class="actions main">{main()}</div>}
    </article>
  );
}
