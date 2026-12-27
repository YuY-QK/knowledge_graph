import { Button } from './Button.tsx';
import { Icon } from './Icon.tsx';

/** 听英语：正常读，和慢一点读 */
export function Listen({ tip, onPlay }: { /** 按钮后面的一句小字 */ tip?: string; onPlay: (slow: boolean) => void }) {
  return (
    <div class="listen-row">
      <Button variant="soft" onClick={() => onPlay(false)}>
        <Icon name="sound" />
        再听一遍
      </Button>
      <Button variant="soft" onClick={() => onPlay(true)}>
        慢一点
      </Button>
      {tip && <small>{tip}</small>}
    </div>
  );
}
