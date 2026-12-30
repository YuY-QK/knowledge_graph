import { INK_SHORTEST, inkLength, inkPoint, judgeStroke, type InkPoint, type InkVerdict, type StrokeData } from '@kg/core';
import { useEffect, useRef, useState } from 'preact/hooks';
import { StrokeOrder, Strokes } from './Strokes.tsx';

interface Props {
  /** 要写的字的笔画 */
  data: StrokeData;
  /** 描着写：格子里一直有浅色的字 */
  trace?: boolean;
  /** 写完了：对还是错；没写完是 null */
  result: boolean | null;
  /** 写完了。clean：没有哪一笔要提示才写对 */
  onDone: (clean: boolean) => void;
}

interface Live {
  pointer: number;
  pen: boolean;
  points: InkPoint[];
}

/** 同一笔错几次就标出怎么写；标了以后再错几次就先放过，免得卡住 */
const MISSES = 3;

const SAYS: Record<Exclude<InkVerdict, 'ok'>, string> = {
  back: '方向反了，换一头起笔',
  early: '还没到这一笔，前面少写了一笔',
  off: '这一笔没对上，再写一次',
};

const lineOf = (points: readonly InkPoint[]) => points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('');

/**
 * 田字格手写：用手指、笔或鼠标一笔一笔写，写一笔判一笔，对了就换成标准的样子。只判笔画和笔顺。
 * 用过笔以后不再理会手指，免得手掌搭在屏幕上也算一笔。换一个字时换一个 key。
 */
export function HandWrite({ data, trace = false, result, onDone }: Props) {
  const [count, setCount] = useState(0);
  const [misses, setMisses] = useState(0);
  const [helped, setHelped] = useState(false);
  const [bad, setBad] = useState<{ path: string; why: string } | null>(null);
  // 点来得比页面刷新快，正在写的这一笔另外记着
  const live = useRef<Live | null>(null);
  const [drawn, setDrawn] = useState('');
  const penSeen = useRef(false);
  const board = useRef<SVGSVGElement>(null);
  const total = data.strokes.length;
  const done = count === total || result !== null;

  // iPad 上不挡住的话，长按会出放大镜，笔写会变成输入文字
  useEffect(() => {
    const stop = (event: Event) => event.preventDefault();
    const node = board.current;
    node?.addEventListener('touchstart', stop, { passive: false });
    return () => node?.removeEventListener('touchstart', stop);
  }, [result === false]);

  if (result === false) return <StrokeOrder data={data} />;

  const at = ({ clientX, clientY }: PointerEvent): InkPoint => {
    const box = board.current!.getBoundingClientRect();
    return inkPoint(clientX - box.left, clientY - box.top, box.width);
  };
  const put = (next: Live | null) => {
    live.current = next;
    setDrawn(next ? lineOf(next.points) : '');
  };
  const start = (event: PointerEvent) => {
    const pen = event.pointerType === 'pen';
    if (done || event.button !== 0 || (penSeen.current && event.pointerType === 'touch')) return;
    // 手掌先碰到、笔后到：手掌那一笔不要了
    if (live.current && !(pen && !live.current.pen)) return;
    if (pen) penSeen.current = true;
    board.current!.setPointerCapture(event.pointerId);
    setBad(null);
    put({ pointer: event.pointerId, pen, points: [at(event)] });
  };
  const move = (event: PointerEvent) => {
    if (live.current?.pointer !== event.pointerId) return;
    const all = event.getCoalescedEvents?.() ?? [];
    put({ ...live.current, points: [...live.current.points, ...(all.length > 0 ? all : [event]).map(at)] });
  };
  const end = (event: PointerEvent) => {
    if (live.current?.pointer !== event.pointerId) return;
    const { points } = live.current;
    put(null);
    if (inkLength(points) < INK_SHORTEST) return;
    const verdict = judgeStroke(points, data, count);
    if (verdict !== 'ok' && misses < MISSES * 2 - 1) {
      setBad({ path: lineOf(points), why: SAYS[verdict] });
      setMisses(misses + 1);
      if (misses + 1 >= MISSES) setHelped(true);
      return;
    }
    setMisses(0);
    setCount(count + 1);
    if (count + 1 === total) onDone(!helped);
  };
  const drop = (event: PointerEvent) => {
    if (live.current?.pointer === event.pointerId) put(null);
  };

  const hinting = !done && misses >= MISSES;
  const said = done ? '' : bad ? (hinting ? `${bad.why}。照着黄色的写` : bad.why) : count === 0 ? '用手指或笔，写在格子里' : `写了 ${count} 笔`;
  return (
    <div class="handwrite">
      <svg
        ref={board}
        class={`hanzi${done ? ' right' : ''}`}
        viewBox="0 0 1024 1024"
        role="img"
        aria-label={`田字格，写了 ${count} 笔，共 ${total} 笔`}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={drop}
      >
        <Strokes>
          {trace && !done && data.strokes.map((path, i) => <path key={i} class="ghost" d={path} />)}
          {hinting && <path class="help" d={data.strokes[count]} />}
          {data.strokes.slice(0, count).map((path, i) => (
            <path key={i} class="ink" d={path} />
          ))}
          {bad && <path class="pen bad" d={bad.path} />}
          {drawn && <path class="pen" d={drawn} />}
        </Strokes>
      </svg>
      <p class="said" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
