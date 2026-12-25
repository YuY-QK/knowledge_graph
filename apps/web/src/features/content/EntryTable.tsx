import './content.css';
import { Icon } from '../../ui/index.ts';

export interface Column<K extends string> {
  key: K;
  label: string;
  /** 占几份宽，不写是 1 */
  width?: number;
}

interface Props<K extends string> {
  label: string;
  columns: Column<K>[];
  rows: Record<K, string>[];
  onChange: (rows: Record<K, string>[]) => void;
  /** 第几行（从 0 数）哪里不对 */
  problems?: ReadonlyMap<number, string[]>;
  /** 第几行有要留意的地方，不影响存 */
  notes?: ReadonlyMap<number, string[]>;
}

/** 从电子表格复制来的：一格里有换行时外面有引号，拆的时候不能断开 */
function readCells(text: string): string[][] {
  const rows = [['']];
  let quoted = false;
  const add = (row: string[], c: string) => (row[row.length - 1] = row.at(-1)! + c);
  const clean = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!;
    const row = rows.at(-1)!;
    if (c === '"' && (quoted || row.at(-1) === '')) {
      if (quoted && clean[i + 1] === '"') add(row, clean[i++]!);
      else quoted = !quoted;
    } else if (c === '\t' && !quoted) row.push('');
    else if (c === '\n' && !quoted) rows.push(['']);
    else add(row, c);
  }
  return rows;
}

/** 直接在页面里填的表。最后总留一个空行；能从电子表格整块复制过来粘贴 */
export function EntryTable<K extends string>({ label, columns, rows, onChange, problems, notes }: Props<K>) {
  const blank = Object.fromEntries(columns.map(({ key }) => [key, ''])) as Record<K, string>;
  const empty = (row: Record<K, string>) => columns.every(({ key }) => !row[key]);
  const last = rows.at(-1);
  const shown = !last || !empty(last) ? [...rows, blank] : rows;
  const paste = (event: ClipboardEvent, y: number, x: number) => {
    const cells = readCells(event.clipboardData?.getData('text/plain') ?? '');
    // 只有一格的照普通粘贴
    if (cells.length === 1 && cells[0]!.length === 1) return;
    event.preventDefault();
    const next = [...shown];
    cells.forEach((line, dy) => {
      const row = { ...(next[y + dy] ?? blank) };
      line.forEach((cell, dx) => {
        const column = columns[x + dx];
        if (column) row[column.key] = cell.trim() as Record<K, string>[K];
      });
      next[y + dy] = row;
    });
    onChange(next);
  };

  return (
    <ol class={columns.length === 2 ? 'entry pairs' : 'entry'} aria-label={label} style={{ '--columns': columns.map(({ width = 1 }) => `minmax(0, ${width}fr)`).join(' ') }}>
      {shown.map((row, y) => {
        const wrong = problems?.get(y);
        return (
          <li key={y} class={wrong ? 'bad' : ''}>
            <i aria-hidden="true">{y + 1}</i>
            <div class="cells">
              {columns.map(({ key, label: name }, x) => (
                <label key={key}>
                  <span>{name}</span>
                  <input
                    type="text"
                    autocomplete="off"
                    aria-label={`第 ${y + 1} 行：${name}`}
                    aria-invalid={Boolean(wrong)}
                    value={row[key]}
                    onInput={(event) => onChange(shown.with(y, { ...row, [key]: event.currentTarget.value }))}
                    onPaste={(event) => paste(event, y, x)}
                  />
                </label>
              ))}
            </div>
            <button type="button" aria-label={`删掉第 ${y + 1} 行`} disabled={y === shown.length - 1 && empty(row)} onClick={() => onChange(shown.filter((_, i) => i !== y))}>
              <Icon name="close" />
            </button>
            {wrong && <p role="status">{wrong.join('；')}</p>}
            {!wrong && notes?.get(y) && <p class="tip">{notes.get(y)!.join('；')}</p>}
          </li>
        );
      })}
    </ol>
  );
}
