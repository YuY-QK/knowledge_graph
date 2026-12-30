import type { StrokeData } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useId, useState } from 'preact/hooks';
import { Button } from './Button.tsx';

/** 田字格，和里面的笔画。笔画资料的 y 朝上，要翻过来 */
export function Strokes({ children }: { children: ComponentChildren }) {
  return (
    <>
      <path class="grid" d="M512 0V1024M0 512H1024" />
      <g transform="translate(0 900) scale(1 -1)">{children}</g>
    </>
  );
}

const length = (line: StrokeData['medians'][number]) => line.reduce((sum, [x, y], i) => (i === 0 ? 0 : sum + Math.hypot(x - line[i - 1]![0], y - line[i - 1]![1])), 0);
/** 一秒写多长，两笔之间停多久 */
const SPEED = 900;
const REST = 0.22;

/** 一笔一笔写给孩子看。打开就写一遍，还能再看 */
export function StrokeOrder({ data: { strokes, medians } }: { data: StrokeData }) {
  const id = useId();
  const [turn, setTurn] = useState(0);
  let wait = 0.2;
  const times = medians.map((line) => {
    const time = Math.max(0.25, length(line) / SPEED);
    const begin = wait;
    wait += time + REST;
    return { time, begin };
  });
  return (
    <div class="handwrite">
      <svg class="hanzi show" viewBox="0 0 1024 1024" role="img" aria-label={`笔顺，共 ${strokes.length} 笔`}>
        <Strokes key={turn}>
          {strokes.map((path, i) => (
            <path key={i} class="ghost" d={path} />
          ))}
          {medians.map((line, i) => (
            <g key={i} clip-path={`url(#${id}-${i})`}>
              <clipPath id={`${id}-${i}`}>
                <path d={strokes[i]} />
              </clipPath>
              <path
                class="draw"
                pathLength="1"
                d={line.map(([x, y], at) => `${at === 0 ? 'M' : 'L'}${x} ${y}`).join('')}
                style={`animation-duration: ${times[i]!.time.toFixed(2)}s; animation-delay: ${times[i]!.begin.toFixed(2)}s`}
              />
            </g>
          ))}
        </Strokes>
      </svg>
      <Button variant="soft" onClick={() => setTurn(turn + 1)}>
        再看一遍笔顺
      </Button>
    </div>
  );
}
