import { bookName, bookOrder, type Family, type Graph, type GraphNode, type Kid } from '@kg/core';
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, ConfirmButton, Notice, OptionGroup, Tag } from '../../ui/index.ts';
import { setHidden } from '../../usecases/content/edit.ts';
import { lastImport, saveContent, savedImport, undoImport, type LastImport } from '../../usecases/content/import.ts';
import { amountText, type Amount } from '../../usecases/content/undo.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import type { Dispatch } from '../app/state.ts';
import { byUnit } from '../common/units.ts';
import { useSave } from '../common/useSave.tsx';
import { TemplateList } from './TemplateList.tsx';
import { Undone } from './Undone.tsx';
import './content.css';

export type ContentPart = 'nodes' | 'templates';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  /** 看知识点还是看模板 */
  part: ContentPart;
  onPart: (part: ContentPart) => void;
  dispatch: Dispatch;
}

/** 家长 · 内容：知识点和模板两层 */
export function ContentTab({ kid, family, graph, part, onPart, dispatch }: Props) {
  return (
    <>
      <OptionGroup
        label="管理什么"
        value={part}
        onChange={onPart}
        options={[
          { value: 'nodes', label: `知识点（${graph.nodes.length}）` },
          { value: 'templates', label: `模板（${family.templates.length}）` },
        ]}
      />
      {part === 'nodes' ? <NodeList kid={kid} graph={graph} dispatch={dispatch} /> : <TemplateList family={family} graph={graph} dispatch={dispatch} />}
    </>
  );
}

/** 内容 · 知识点：录入和管理知识点、题目 */
function NodeList({ kid, graph, dispatch }: { kid: Kid; graph: Graph; dispatch: Dispatch }) {
  const save = useSave();
  const [undone, setUndone] = useState<Amount | null>(null);
  const recent = lastImport();
  const [older, setOlder] = useState<LastImport | null>(null);
  useEffect(() => {
    if (!recent) savedImport().then(setOlder, () => {});
  }, []);
  const undo = () =>
    void save.run(async () => {
      setUndone(await undoImport());
      setOlder(null);
    });
  const hidden = [...graph.byId.values()].filter((node) => node.hidden);
  const books = new Map<number, GraphNode[]>();
  for (const node of graph.nodes) books.set(bookOrder(node.book), [...(books.get(bookOrder(node.book)) ?? []), node]);
  const titleOf = (id: string) => graph.byId.get(id)?.title ?? '（已经删掉的）';
  const current = { grade: kid.grade, term: 1 as const };

  return (
    <>
      <div class="content-actions">
        <Button onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'editNode', book: current } })}>新建知识点</Button>
        <Button variant="soft" onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'manyNodes', book: current } })}>
          一次加很多个
        </Button>
      </div>
      {save.error}
      {undone && <Undone kept={undone} />}
      {recent && (
        <Notice>
          刚才录入了 {amountText(recent)}。
          <Button variant="text" disabled={save.busy} onClick={undo}>
            撤销这次录入
          </Button>
        </Notice>
      )}
      {graph.issues.length > 0 && (
        <Notice tone="bad" title="这些前置关系没有算进去">
          <ul class="messages">
            {graph.issues.map(({ kind, node, requires }) => (
              <li key={`${node}/${requires}`}>
                「{titleOf(node)}」要先会「{titleOf(requires)}」：
                {kind === 'missing' ? '那个知识点已经不在了' : kind === 'later' ? '那个知识点更晚才学' : '绕成了圈'}
              </li>
            ))}
          </ul>
        </Notice>
      )}
      {[...books].map(([order, nodes]) => {
        const bare = nodes.filter((node) => !hasQuiz(node)).length;
        return (
          <details class="book-list" key={order} open={nodes[0]!.book.grade === kid.grade}>
            <summary>
              <b>{bookName(nodes[0]!.book)}</b> {nodes.length} 个{bare > 0 && `，${bare} 个还没有题`}
            </summary>
            {byUnit(nodes).map(([unit, list]) => (
              <Fragment key={unit}>
                {unit && <h4>{unit}</h4>}
                <ul>
                  {list.map((node) => (
                    <Row key={node.id} node={node} dispatch={dispatch} />
                  ))}
                </ul>
              </Fragment>
            ))}
          </details>
        );
      })}
      {hidden.length > 0 && (
        <>
          <h3>藏起来的（{hidden.length}）</h3>
          <ul class="node-list">
            {hidden.map((node) => (
              <li key={node.id}>
                <span>
                  {node.title}
                  <small>{bookName(node.book)}</small>
                </span>
                <Button variant="soft" aria-label={`放回来：${node.title}`} disabled={save.busy} onClick={() => void save.run(() => setHidden(node.id, false))}>
                  放回来
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <details class="book-list excel">
        <summary>用 Excel 表格导入、导出</summary>
        <p class="muted">已经有整理好的表格，或者想把内容存成一份表格时用。平时直接在上面写就行。表格里只有知识点和自己写的题，没有模板。</p>
        <div class="content-actions">
          <Button variant="soft" onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'import' } })}>
            导入表格
          </Button>
          <Button variant="soft" disabled={save.busy} onClick={() => void save.run(saveContent)}>
            导出现在的内容
          </Button>
        </div>
        {!recent && older && (
          <>
            <p class="muted">
              {new Date(older.at).getMonth() + 1} 月 {new Date(older.at).getDate()} 日录入了 {amountText(older) || '一些改动'}。撤销时，后来改过、用过的会留着。
            </p>
            <ConfirmButton confirm="再点一次，撤销上次录入" disabled={save.busy} onConfirm={undo}>
              撤销上次录入
            </ConfirmButton>
          </>
        )}
      </details>
      <p class="muted">
        自带的知识点和题目整理自开源的《中国 K12 数学知识图谱》，操作台来自《看得见的数学》，知识点和题目不能用来赚钱。题目没有经过老师审核，发现不对的可以改掉或不用。
      </p>
      <a class="small-link" href={`${import.meta.env.BASE_URL}licenses.txt`} target="_blank" rel="noopener noreferrer">
        来源和许可
      </a>
    </>
  );
}

function Row({ node, dispatch }: { node: GraphNode; dispatch: Dispatch }) {
  const mark = node.custom ? '新建的' : node.changed || node.questions.length > 0 ? '改过' : null;
  return (
    <li>
      <Button variant="text" onClick={() => dispatch({ type: 'openNode', node: node.id, book: bookOrder(node.book) })}>
        {node.title}
      </Button>
      {mark && <Tag>{mark}</Tag>}
      {!hasQuiz(node) && <Tag tone="explain">没有题</Tag>}
      <span class="row">
        <Button variant="soft" aria-label={`编辑：${node.title}`} onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'editNode', node: node.id, book: node.book } })}>
          编辑
        </Button>
        <Button variant="soft" aria-label={`题目：${node.title}`} onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'questions', node: node.id } })}>
          题目
        </Button>
      </span>
    </li>
  );
}
