import { starPath } from './star.ts';

const STAR = starPath(80);

/** 做完以后的大星星：弹出来，散开一圈光 */
export function BigStar() {
  return (
    <svg class="big-star" viewBox="-130 -112 260 224" aria-hidden="true">
      <defs>
        <radialGradient id="big-halo">
          <stop offset="30%" stop-color="var(--star)" stop-opacity={0.85} />
          <stop offset="100%" stop-color="var(--star)" stop-opacity={0} />
        </radialGradient>
        <linearGradient id="big-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--star-1)" />
          <stop offset="100%" stop-color="var(--star-2)" />
        </linearGradient>
      </defs>
      <circle class="glow" r={112} />
      <circle class="wave" r={70} />
      <path d={STAR} />
    </svg>
  );
}
