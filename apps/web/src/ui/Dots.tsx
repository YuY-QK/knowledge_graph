/** 做题进度点。results 是已经答过的对错 */
export function Dots({ total, results, current }: { total: number; results: boolean[]; current: number }) {
  const right = results.filter(Boolean).length;
  const label = `第 ${current + 1} 题，共 ${total} 题，答对 ${right} 道，做错 ${results.length - right} 道`;
  return (
    <div class="dots" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => {
        const done = results[i];
        const name = done === undefined ? (i === current ? 'c' : '') : done ? 'r' : 'w';
        return (
          <i key={i} class={name}>
            {done === undefined ? '' : done ? '✓' : '✗'}
          </i>
        );
      })}
    </div>
  );
}
