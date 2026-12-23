import { bookName, bookOrder } from '@kg/core';
import { Field } from '../../ui/index.ts';
import { LABS, type Lab } from '../../usecases/content/labs.ts';

const BOOKS = LABS.reduce((books, lab) => books.set(bookOrder(lab.book), [...(books.get(bookOrder(lab.book)) ?? []), lab]), new Map<number, Lab[]>());

/** 选“做”这一步打开哪个操作台，不选是空字符串 */
export function LabSelect({ value, onChange }: { value: string; onChange: (lab: string) => void }) {
  return (
    <Field label="动手做（“做”这一步打开哪个操作台）">
      {(control) => (
        <select {...control} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
          <option value="">不用</option>
          {[...BOOKS].map(([order, list]) => (
            <optgroup key={order} label={bookName(list[0]!.book)}>
              {list.map((lab) => (
                <option key={lab.id} value={lab.id}>
                  {lab.page}：{lab.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      )}
    </Field>
  );
}
