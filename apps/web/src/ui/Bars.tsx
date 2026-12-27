import { useState } from 'preact/hooks';

export interface Bar {
  /** 横轴上写的；空的就不写 */
  label: string;
  value: number;
  /** 柱子上面写的 */
  mark: string;
  /** 指到或点到时说的一整句，也给读屏用 */
  about: string;
}

const TALL = 118;

/** 柱形图。指到或点到哪根，上面那行就说哪根 */
export function Bars({ label, bars, hint }: { label: string; bars: Bar[]; hint: string }) {
  const [on, setOn] = useState<number | null>(null);
  const top = Math.max(1, ...bars.map(({ value }) => value));
  return (
    <div onPointerLeave={(event) => event.pointerType === 'mouse' && setOn(null)}>
      <p class="muted" aria-hidden="true">
        {(on !== null && bars[on]?.about) || hint}
      </p>
      <ol class="bars" aria-label={label}>
        {bars.map((bar, i) => (
          <li key={i} class={i === on ? 'on' : undefined} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}>
            <div aria-hidden="true">
              <b>{bar.mark}</b>
              {bar.value > 0 && <i style={{ height: `${Math.max(4, (bar.value / top) * TALL)}px` }} />}
            </div>
            <small aria-hidden="true">{bar.label}</small>
            <span class="sr">{bar.about}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
