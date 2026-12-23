import { ALL_BOOKS, bookOrder, type Book } from '@kg/core';
import { useCallback, useState } from 'preact/hooks';
import { Checkbox, Sheet } from '../../ui/index.ts';
import { checkNodes, type NodeRow } from '../../usecases/content/entry.ts';
import { BookSelect } from '../common/BookSelect.tsx';
import { ManyForm } from './ManyForm.tsx';
import './content.css';

/** 一次加很多个知识点：选好哪一册，照着课本目录往下写 */
export function ManyNodes({ book: first, onClose }: { book: Book; onClose: () => void }) {
  const [book, setBook] = useState(bookOrder(first));
  const [chain, setChain] = useState(false);
  const check = useCallback(
    (rows: NodeRow[]) => checkNodes(ALL_BOOKS.find((one) => bookOrder(one) === book) ?? first, rows, chain),
    [book, chain],
  );
  return (
    <Sheet title="一次加很多个知识点" wide closeOnBackdrop={false} onClose={onClose}>
      <ManyForm
        draftKey="many-nodes"
        label="知识点"
        unit="个知识点"
        columns={[{ key: 'title', label: '名字' }, { key: 'requires', label: '要先会的（可以不写）' }, { key: 'summary', label: '一句话说明（可以不写）' }]}
        check={check}
        added={({ plan }) => plan.nodes.added}
        leaveLabel="关闭"
        onLeave={onClose}
      >
        <p class="muted">照着课本目录一行写一个，先学的写在前面。也可以从电子表格里复制几列，粘贴到第一格。</p>
        <BookSelect value={book} onChange={setBook} />
        <Checkbox label="按顺序学：每一个都要先会上一个" checked={chain} onChange={setChain} />
      </ManyForm>
    </Sheet>
  );
}
