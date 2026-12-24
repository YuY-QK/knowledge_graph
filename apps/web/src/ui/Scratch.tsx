import { useRef, useState } from 'preact/hooks';
import { Button } from './Button.tsx';
import { Icon } from './Icon.tsx';

interface Stroke {
  pointer: number;
  pen: boolean;
  path: string;
}

/**
 * 草稿板：用手指、笔或鼠标写画，不存。换一题时换一个 key，就是新的一张。
 * 用过笔以后不再理会手指，免得手掌搭在屏幕上画出线来。
 */
export function Scratch() {
  const [done, setDone] = useState<string[]>([]);
  const [now, setNow] = useState<Stroke | null>(null);
  // 一次移动会来好几个点，等页面重画就漏了，所以另外记着正在画的这一笔
  const live = useRef<Stroke | null>(null);
  const penSeen = useRef(false);
  const board = useRef<SVGSVGElement>(null);

  const put = (stroke: Stroke | null) => {
    live.current = stroke;
    setNow(stroke);
  };
  const at = ({ clientX, clientY }: PointerEvent) => {
    const box = board.current!.getBoundingClientRect();
    return `${(clientX - box.left).toFixed(1)} ${(clientY - box.top).toFixed(1)}`;
  };

  const start = (event: PointerEvent) => {
    const pen = event.pointerType === 'pen';
    if (event.button !== 0 || (!pen && penSeen.current && event.pointerType === 'touch')) return;
    // 手掌先碰到、笔后到：手掌那一笔不要了
    if (live.current && !(pen && !live.current.pen)) return;
    if (pen) penSeen.current = true;
    board.current!.setPointerCapture(event.pointerId);
    // 只点一下也要留下一个点
    put({ pointer: event.pointerId, pen, path: `M${at(event)}l0 0` });
  };
  const move = (event: PointerEvent) => {
    if (live.current?.pointer !== event.pointerId) return;
    const points = event.getCoalescedEvents?.() ?? [];
    put({ ...live.current, path: live.current.path + (points.length > 0 ? points : [event]).map((point) => `L${at(point)}`).join('') });
  };
  const end = (event: PointerEvent) => {
    if (live.current?.pointer !== event.pointerId) return;
    const { path } = live.current;
    setDone((before) => [...before, path]);
    put(null);
  };
  const drop = (event: PointerEvent) => {
    if (live.current?.pointer === event.pointerId) put(null);
  };

  const empty = done.length === 0;
  return (
    <section class="scratch" aria-label="草稿板">
      <svg ref={board} role="img" aria-label={empty ? '空白的草稿' : `草稿，写了 ${done.length} 笔`} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={drop}>
        {[...done, ...(now ? [now.path] : [])].map((path, i) => (
          <path key={i} d={path} />
        ))}
      </svg>
      {empty && !now && <p aria-hidden="true">在这里打草稿，做下一题时会自动擦掉</p>}
      <div>
        <Button variant="soft" disabled={empty} onClick={() => setDone(done.slice(0, -1))}>
          <Icon name="undo" />
          退一笔
        </Button>
        <Button variant="soft" disabled={empty} onClick={() => setDone([])}>
          <Icon name="erase" />
          全擦掉
        </Button>
      </div>
    </section>
  );
}
