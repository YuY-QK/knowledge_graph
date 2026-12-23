const PATHS = {
  sound: 'M3 9v6h4l5 4V5L7 9zM15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12',
  hand: 'M9 12.5V5a1.6 1.6 0 0 1 3.2 0v5.8l4.6 1a2.2 2.2 0 0 1 1.7 2.5l-.6 3.4a3.4 3.4 0 0 1-3.4 2.8h-2.2a3.4 3.4 0 0 1-2.7-1.4L5.6 14.8a1.5 1.5 0 0 1 2.3-1.9z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
} as const;

/** 按钮里的小图标，只作装饰，旁边一定有文字 */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
