import { Icon } from './Icon.tsx';

/** 一道题的结果。fixed 是先做错、又补对了一道同类的 */
export type SlotResult = 'right' | 'wrong' | 'fixed';

/** 做题进度，一题一格。results 是已经答过的对错 */
export function Dots({ total, results, current }: { total: number; results: readonly SlotResult[]; current: number }) {
  const wrong = results.filter((result) => result === 'wrong').length;
  const label = `第 ${current + 1} 题，共 ${total} 题，答对 ${results.length - wrong} 道，做错 ${wrong} 道`;
  return (
    <div class="dots" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => {
        const result = results[i];
        const names = [result === undefined ? '' : result === 'wrong' ? 'w' : 'r', i === current && 'c'];
        return (
          <i key={i} class={names.filter(Boolean).join(' ')}>
            {result !== undefined && <Icon name={result === 'wrong' ? 'close' : 'check'} />}
          </i>
        );
      })}
    </div>
  );
}
