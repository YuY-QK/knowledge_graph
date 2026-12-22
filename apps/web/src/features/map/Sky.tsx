import './sky.css';

/** 固定种子的随机数：每次打开，星空都一样 */
function scatter(seed: number) {
  let s = seed;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

/** 画布按 1000×1000 算，画面是什么形状都铺满 */
const dots = (count: number, seed: number) => {
  const next = scatter(seed);
  return Array.from({ length: count }, () => `M${(next() * 1000).toFixed(0)} ${(next() * 1000).toFixed(0)}h.01`).join('');
};
const LAYERS = [
  { name: 'far', d: dots(210, 7) },
  { name: 'mid', d: dots(80, 23) },
  { name: 'warm', d: dots(26, 41) },
  { name: 'near', d: dots(16, 59) },
];
const twinkles = (() => {
  const next = scatter(97);
  return Array.from({ length: 14 }, () => ({ x: next() * 100, y: next() * 100, delay: next() * -6 }));
})();

/** 星空背景：星云和银河用渐变，星点分几层，少数几颗慢慢闪 */
export function Sky() {
  return (
    <div class="sky" aria-hidden="true">
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
        {LAYERS.map(({ name, d }) => (
          <path key={name} class={name} d={d} />
        ))}
      </svg>
      {twinkles.map(({ x, y, delay }, i) => (
        <i key={i} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }} />
      ))}
    </div>
  );
}
