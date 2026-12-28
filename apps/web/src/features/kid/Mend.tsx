import { bookOrder, type Family, type Graph, type GraphNode, type Kid, type KidView, type RelatedKind } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { Button, ConfirmButton, NodeChip } from '../../ui/index.ts';
import { relatedStars } from '../../usecases/content/themes.ts';
import { disconnect, dropNote } from '../../usecases/family/parent.ts';
import type { Dispatch } from '../app/state.ts';
import { LINK_NAME } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import { MistakeText } from './MistakeText.tsx';
import { Roots } from './Roots.tsx';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  shown: readonly string[];
  node: GraphNode;
  showRoots: boolean;
  dispatch: Dispatch;
  /** 家长模式才有：每条根源下面的按钮 */
  rootActions?: (node: string) => ComponentChildren;
  /** 家长的操作，放在错题下面 */
  children?: ComponentChildren;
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

/** 补：错题、哪里没学牢、前后有关系的知识点、家长写的补充 */
export function Mend({ kid, family, graph, view, shown, node, showRoots, dispatch, rootActions, children }: Props) {
  const parent = rootActions !== undefined;
  const mistakes = family.mistakes.filter((m) => m.kid === kid.id && m.node === node.id && m.fixedAt === null).reverse();
  const before = node.requires.filter((id) => shown.includes(id));
  const after = shown.filter((id) => graph.byId.get(id)!.requires.includes(node.id));
  /** 家长连的在下面单独写，可以断开 */
  const linked = new Set(family.links.flatMap(({ from, to }) => (from === node.id ? [to] : to === node.id ? [from] : [])));
  const kinds = [...relatedStars(graph, family, node.id)].filter(([id]) => !linked.has(id));
  const ofKind = (kind: RelatedKind) => kinds.filter(([, one]) => one === kind).map(([id]) => id);
  const bookOf = (id: string) => bookOrder(graph.byId.get(id)!.book);
  const again = ofKind('again');
  const related = family.links.flatMap((link) => {
    const other = link.from === node.id ? link.to : link.to === node.id ? link.from : null;
    return other !== null && graph.byId.get(other)?.hidden === false ? [{ link, other }] : [];
  });
  const notes = family.notes.filter((note) => note.node === node.id);
  const editing = useSave();
  const open = (id: string) => dispatch({ type: 'openNode', node: id });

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
    <>
      <section>
        <h3>{mistakes.length > 0 ? `这里有 ${mistakes.length} 道错题` : '错题'}</h3>
        {mistakes.length === 0 && <p>没有要订正的错题，真棒！</p>}
        <ul class="mistakes">
          {mistakes.map((mistake) => (
            <li key={mistake.id}>
              <MistakeText mistake={mistake} />
            </li>
          ))}
        </ul>
      </section>
      {!parent && view.star(node.id).state !== 'unlearned' && (
        <div class="actions">
          <Button variant="soft" wide aria-expanded={showRoots} onClick={() => dispatch({ type: 'toggleRoots', node: node.id })}>
            {showRoots ? '收起根源' : '老是错？找找根源'}
          </Button>
        </div>
      )}
      {children}
      {showRoots && <Roots node={node.id} graph={graph} view={view} onOpen={open} {...(rootActions && { actions: rootActions })} />}
      {chips('学它之前要先会', before)}
      {chips('学会它，就可以去学', after)}
      {chips('以前学过一次，这次学得更深', again.filter((id) => bookOf(id) < bookOf(node.id)))}
      {chips('以后还会再学一次', again.filter((id) => bookOf(id) > bookOf(node.id)))}
      {chips('容易和它弄混', ofKind('mixed'))}
      {chips('也有关系', ofKind('linked'))}
      {related.length > 0 && (
        <section>
          <h3>家长连的</h3>
          <div class="links">
            {related.map(({ link, other }) => (
              <div key={link.id}>
                <span>{LINK_NAME[link.kind]}</span>
                <NodeChip
                  state={view.star(other).state}
                  label={graph.byId.get(other)!.title}
                  onClick={() => dispatch({ type: 'openNode', node: other, book: bookOrder(graph.byId.get(other)!.book) })}
                />
                {parent && (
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
                {parent && (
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
    </>
  );
}
