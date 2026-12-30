import { useState } from 'preact/hooks';
import { Button } from './Button.tsx';

interface Props {
  /** 要填的写成 _，别的照样显示，如“但悲不见__同。”；换行就另起一行 */
  cloze: string;
  /** 可以填的字块，会有几个用不上 */
  tiles: readonly string[];
  /** 答完了：对还是错；没答是 null */
  result: boolean | null;
  /** 按先后放好的字块 */
  onFill: (placed: string[]) => void;
}

/** 点字块填空：点下面的字，填进第一个空；点填好的，放回去。背诗文用，不用系统键盘 */
export function ClozeIn({ cloze, tiles, result, onFill }: Props) {
  const rows = cloze.split('\n').map((row) => [...row]);
  const total = rows.flat().filter((char) => char === '_').length;
  /** 每个空里是第几块；null 是空着 */
  const [slots, setSlots] = useState<(number | null)[]>(() => Array.from({ length: total }, () => null));
  const done = result !== null;
  const next = slots.indexOf(null);
  let at = 0;
  return (
    <div class="cloze">
      <div class={`spell letters-box${rows.length > 1 ? ' lines' : ''}`} role="group" aria-label="把字填在空里">
        {rows.map((row, i) => (
          <div key={i} class={`letters${done ? (result ? ' right' : ' wrong') : ''}`} style={`--count: ${row.reduce((sum, char) => sum + (char === '_' ? 1 : 0.5), 0)}`}>
            {row.map((char, j) => {
              if (char !== '_') return <span key={j}>{char}</span>;
              const slot = at++;
              const tile = slots[slot] ?? null;
              const text = tile === null ? '' : tiles[tile]!;
              return (
                <button
                  type="button"
                  key={j}
                  class={!done && slot === next ? 'on' : ''}
                  disabled={done || tile === null}
                  aria-label={tile === null ? `第 ${slot + 1} 个空，还没填` : `第 ${slot + 1} 个空：${text}，点一下放回去`}
                  onClick={() => setSlots(slots.with(slot, null))}
                >
                  {text}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {done ? (
        <p class={`spell-mark${result ? '' : ' bad'}`}>{result ? '✓ 对了' : '✗ 你填的'}</p>
      ) : (
        <>
          <div class={`tiles-box${rows.length > 1 ? ' lines' : ''}`} role="group" aria-label="可以填的字">
            {tiles.map((text, tile) => (
              <button type="button" key={tile} disabled={next < 0 || slots.includes(tile)} class={slots.includes(tile) ? 'used' : ''} onClick={() => setSlots(slots.with(next, tile))}>
                {text}
              </button>
            ))}
          </div>
          <Button wide disabled={next >= 0} onClick={() => onFill(slots.map((tile) => tiles[tile!]!))}>
            填好了
          </Button>
        </>
      )}
    </div>
  );
}
