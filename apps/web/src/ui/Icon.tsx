const PATHS = {
  sound: 'M3 9v6h4l5 4V5L7 9zM15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12',
  hand: 'M9 12.5V5a1.6 1.6 0 0 1 3.2 0v5.8l4.6 1a2.2 2.2 0 0 1 1.7 2.5l-.6 3.4a3.4 3.4 0 0 1-3.4 2.8h-2.2a3.4 3.4 0 0 1-2.7-1.4L5.6 14.8a1.5 1.5 0 0 1 2.3-1.9z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  back: 'm14.5 6-6 6 6 6',
  go: 'm9.5 6 6 6-6 6',
  close: 'm7 7 10 10M17 7 7 17',
  plus: 'M12 6v12M6 12h12',
  minus: 'M6 12h12',
  erase: 'M9.2 6H19a1.8 1.8 0 0 1 1.8 1.8v8.4A1.8 1.8 0 0 1 19 18H9.2L3.4 12zM12 9.8l4.4 4.4M16.4 9.8 12 14.2',
  check: 'm6 12.5 4 4 8-9',
  star: 'm12 4 2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z',
  bulb: 'M9.5 17.5h5M10.3 20.5h3.4M8.9 14.6a5.6 5.6 0 1 1 6.2 0c-.5.4-.8.9-.8 1.4H9.7c0-.5-.3-1-.8-1.4z',
  bookmark: 'M7 4.5h10V20l-5-3.8L7 20z',
  constellation: 'M7.4 15.3l3-5.6M12.8 9.2l3.1 3.6M18 12.6l.8-4.2M6.5 15.5a1.6 1.6 0 1 0 .01 0M11.3 6.4a1.6 1.6 0 1 0 .01 0M17.3 12.8a1.6 1.6 0 1 0 .01 0M19.2 5.2a1.6 1.6 0 1 0 .01 0',
  grid: 'M5 5h5.4v5.4H5zM13.6 5H19v5.4h-5.4zM5 13.6h5.4V19H5zM13.6 13.6H19V19h-5.4z',
} as const;

export type IconName = keyof typeof PATHS;

/** 按钮里的小图标，只作装饰，旁边一定有文字 */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
