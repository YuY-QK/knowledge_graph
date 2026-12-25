import { ALL_BOOKS, bookName, bookOrder } from '@kg/core';
import { Field } from '../../ui/index.ts';

/** 选哪一册，值是 bookOrder */
export function BookSelect({ value, onChange }: { value: number; onChange: (book: number) => void }) {
  return (
    <Field label="哪一册">
      {(control) => (
        <select {...control} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))}>
          {ALL_BOOKS.map((one) => (
            <option key={bookOrder(one)} value={bookOrder(one)}>
              {bookName(one)}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
