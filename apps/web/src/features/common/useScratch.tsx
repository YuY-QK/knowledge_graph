import { useState } from 'preact/hooks';
import { Button, Icon, Scratch } from '../../ui/index.ts';

/** 做题时的草稿板。turn 变了就换一张新的；打开以后一直开着，直到自己收起 */
export function useScratch(turn: string) {
  const [open, setOpen] = useState(false);
  return {
    /** 放在弹层标题旁边的开关 */
    button: (
      <Button variant="soft" aria-pressed={open} onClick={() => setOpen(!open)}>
        <Icon name="pencil" />
        {open ? '收起草稿' : '打草稿'}
      </Button>
    ),
    board: open && <Scratch key={turn} />,
  };
}
