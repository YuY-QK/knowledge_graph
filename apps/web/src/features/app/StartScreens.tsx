// 进入星图之前的几种画面：正在打开、读不了数据、还没有孩子
import type { ComponentChildren } from 'preact';
import { Button, Notice, starPath } from '../../ui/index.ts';
import { Sky } from '../map/Sky.tsx';
import { Logo } from './Logo.tsx';

/** 一小片星图：下面的都学会了，正要点亮顶上那颗 */
const STARS = [
  { x: 92, y: 206, size: 13, state: 'lit' },
  { x: 214, y: 220, size: 15, state: 'lit' },
  { x: 160, y: 146, size: 17, state: 'lit' },
  { x: 280, y: 60, size: 26, state: 'lit' },
  { x: 352, y: 190, size: 13, state: 'lit' },
  { x: 402, y: 68, size: 15, state: 'ready' },
  { x: 474, y: 168, size: 12, state: 'off' },
  { x: 236, y: -18, size: 13, state: 'off' },
  { x: 356, y: -24, size: 13, state: 'off' },
] as const;
const LINES = [
  [0, 2, 'on'], [1, 2, 'on'], [1, 3, 'on'], [2, 3, 'on'], [4, 3, 'on'], [4, 5, ''], [3, 7, ''], [3, 8, ''], [5, 8, ''], [6, 5, ''],
] as const;

function Constellation() {
  return (
    <svg class="start-art" viewBox="40 -46 480 282" aria-hidden="true">
      <defs>
        <linearGradient id="start-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--star-glow)" />
          <stop offset="75%" stop-color="var(--star-2)" />
        </linearGradient>
        <radialGradient id="start-halo">
          <stop offset="20%" stop-color="var(--star)" stop-opacity={0.45} />
          <stop offset="100%" stop-color="var(--star)" stop-opacity={0} />
        </radialGradient>
      </defs>
      {LINES.map(([from, to, tone]) => {
        const [a, b] = [STARS[from], STARS[to]];
        const [low, high] = [a.y - a.size * 1.5, b.y + b.size * 1.2];
        const middle = (low + high) / 2;
        return <path key={`${from}-${to}`} class={`line ${tone}`} d={`M${a.x} ${low}C${a.x} ${middle} ${b.x} ${middle} ${b.x} ${high}`} />;
      })}
      {STARS.map(({ x, y, size, state }) => (
        <g key={`${x}`} transform={`translate(${x} ${y})`}>
          {state === 'lit' && <circle r={size * 2.5} />}
          <path class={state} d={starPath(size)} />
        </g>
      ))}
    </svg>
  );
}

function Start({ children }: { children: ComponentChildren }) {
  return (
    <main class="start">
      <Sky />
      <Constellation />
      <h1>
        <Logo />
      </h1>
      {children}
    </main>
  );
}

const DeviceTestLink = () => (
  <a class="small-link" href="#/check">
    设备测试
  </a>
);

export const Loading = () => (
  <Start>
    <p>正在打开…</p>
  </Start>
);

export const Failed = () => (
  <Start>
    <Notice tone="bad" title="这台设备读不了数据">
      请确认没有用“无痕浏览”，从主屏幕图标重新打开。还是不行的话，清理一下设备空间再试。
    </Notice>
    <Button variant="star" onClick={() => location.reload()}>
      重新打开
    </Button>
    <DeviceTestLink />
  </Start>
);

/** 家里已经设了家长密码，这台设备还没连上：只能先输密码，不给一个空的应用 */
export const Locked = ({ banner, onSync }: { banner: ComponentChildren; onSync: () => void }) => (
  <Start>
    <p>请家长输一次密码，连上这台设备。</p>
    {banner}
    <Button variant="star" onClick={onSync}>
      输家长密码
    </Button>
    <DeviceTestLink />
  </Start>
);

/** 不传 onSync：这里不能同步 */
export const Welcome = ({ banner, onAdd, onRestore, onSync }: { banner: ComponentChildren; onAdd: () => void; onRestore: () => void; onSync: (() => void) | undefined }) => (
  <Start>
    <p>先添加一个孩子，就能看到星图了。</p>
    {banner}
    <Button variant="star" onClick={onAdd}>
      添加孩子
    </Button>
    <Button variant="soft" onClick={onRestore}>有备份文件，从备份恢复</Button>
    {onSync && <Button variant="soft" onClick={onSync}>别的设备上已经有了，连上同步</Button>}
    <DeviceTestLink />
  </Start>
);
