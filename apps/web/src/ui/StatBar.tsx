export interface Segment {
  label: string;
  count: number;
  /** 传设计变量，如 var(--star) */
  color: string;
}

/** 分段的统计条，下面写出每一段的数 */
export function StatBar({ segments }: { segments: Segment[] }) {
  return (
    <div class="stat-bar">
      <div class="seg" aria-hidden="true">
        {segments.map(({ label, count, color }) => count > 0 && <i key={label} style={{ flex: count, background: color }} />)}
      </div>
      <p>{segments.map(({ label, count }) => `${label} ${count}`).join(' · ')}</p>
    </div>
  );
}
