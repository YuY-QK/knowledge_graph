import type { Kid } from '@kg/core';

interface Props {
  kids: Kid[];
  current: string;
  onPick: (kid: string) => void;
}

/** 顶栏：应用名和使用者切换。“家长”入口由后面的批次加在孩子后面 */
export function TopBar({ kids, current, onPick }: Props) {
  return (
    <header class="topbar">
      <h1>知识星图</h1>
      <nav class="who" aria-label="使用者">
        {kids.map((kid) => (
          <button type="button" key={kid.id} aria-pressed={kid.id === current} onClick={() => onPick(kid.id)}>
            {kid.name}
          </button>
        ))}
      </nav>
    </header>
  );
}
