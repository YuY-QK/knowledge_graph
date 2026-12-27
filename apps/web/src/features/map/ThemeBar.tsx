import type { MapTheme } from '@kg/core';
import { useEffect, useRef } from 'preact/hooks';

/** 几大块轮着用的颜色 */
export const areaTone = ({ area }: MapTheme): string => `tone-${'abcde'[area % 5]!}`;

interface Props {
  themes: readonly MapTheme[];
  /** 正在看哪一团 */
  current: string | null;
  lit: (id: string) => boolean;
  onPick: (theme: MapTheme) => void;
}

export const litCount = (theme: MapTheme, lit: (id: string) => boolean): number => theme.nodes.filter(lit).length;

/** 星图上面的一排主题：点一个，飞到那一团 */
export function ThemeBar({ themes, current, lit, onPick }: Props) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = list.current!;
    const button = row.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (button) row.scrollTo({ left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
  }, [current]);
  return (
    <div class="books themes" role="group" aria-label="看哪个主题" ref={list}>
      {themes.map((theme) => {
        const { name, nodes } = theme;
        const count = litCount(theme, lit);
        return (
          <button type="button" key={name} class={areaTone(theme)} aria-pressed={name === current} aria-label={`${name}，${nodes.length} 颗，亮了 ${count} 颗`} onClick={() => onPick(theme)}>
            <i aria-hidden="true" />
            {name}
            <small>
              {count}/{nodes.length}
            </small>
          </button>
        );
      })}
    </div>
  );
}
