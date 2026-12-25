import { bookName, bookOrder, type GraphNode } from '@kg/core';
import { Field } from '../../ui/index.ts';

interface Props {
  label: string;
  nodes: readonly GraphNode[];
  /** 没选时是空字符串 */
  value: string;
  onChange: (node: string) => void;
  error?: string | undefined;
}

/** 从下拉列表里选一个知识点，按册分组 */
export function NodeSelect({ label, nodes, value, onChange, error }: Props) {
  const books = new Map<number, GraphNode[]>();
  for (const node of nodes) books.set(bookOrder(node.book), [...(books.get(bookOrder(node.book)) ?? []), node]);
  return (
    <Field label={label} {...(error && { error })}>
      {(control) => (
        <select {...control} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
          <option value="">点这里选</option>
          {[...books].map(([order, list]) => (
            <optgroup key={order} label={bookName(list[0]!.book)}>
              {list.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      )}
    </Field>
  );
}
