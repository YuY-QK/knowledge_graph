import { useState } from 'preact/hooks';
import { Button } from './Button.tsx';

interface Props {
  /** 打乱的词 */
  tiles: readonly string[];
  /** 句末的标点，一直显示在后面 */
  end: string;
  /** 答完了：对还是错；没答是 null */
  result: boolean | null;
  /** 排好的一句，带句末的标点 */
  onFill: (sentence: string) => void;
}

/** 连词成句：点下面的词，一个个放上去；点上面的词，放回来 */
export function WordOrder({ tiles, end, result, onFill }: Props) {
  /** 按放的先后，记着是第几块 */
  const [placed, setPlaced] = useState<number[]>([]);
  const done = result !== null;
  return (
    <div class="order">
      <div class={`line${done ? (result ? ' right' : ' wrong') : ''}`} role="group" aria-label="排好的句子">
        {placed.map((tile, at) => (
          <button type="button" key={tile} disabled={done} aria-label={`${tiles[tile]}，点一下放回去`} onClick={() => setPlaced(placed.filter((_, i) => i !== at))}>
            {tiles[tile]}
          </button>
        ))}
        {placed.length === 0 && <span class="muted">点下面的词，按顺序排成一句话</span>}
        {placed.length > 0 && <b>{end}</b>}
        {done && <i>{result ? '✓ 对了' : '✗ 你排的'}</i>}
      </div>
      {!done && (
        <>
          <div class="tiles-box" role="group" aria-label="可以用的词">
            {tiles.map((word, tile) => (
              <button type="button" key={tile} disabled={placed.includes(tile)} onClick={() => setPlaced([...placed, tile])}>
                {word}
              </button>
            ))}
          </div>
          <Button wide disabled={placed.length < tiles.length} onClick={() => onFill(placed.map((tile) => tiles[tile]).join(' ') + end)}>
            排好了
          </Button>
        </>
      )}
    </div>
  );
}
