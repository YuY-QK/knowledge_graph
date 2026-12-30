// 拖动、双指缩放、滚轮、飞到某一处。只改 <g> 的 transform，不重新渲染星星
import type { Box, Point } from '@kg/core';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { centerOn, clampView, farStar, fitView, flight, frameView, inView, isFar, openingView, themeScale, zoomAt, type Size, type View } from './view.ts';

/** 手指移动超过这么多像素就算拖动，不算点 */
const TAP_SLOP = 10;
/** 飞过去要多久 */
const FLY_MS = 450;

interface Pointer {
  x: number;
  y: number;
  startX: number;
  startY: number;
}
/** 看哪里：对准的点，和它所在那一团的范围 */
export interface Place {
  at: Point;
  frame: Box;
}

interface Options {
  content: Size;
  /** 变了就回到打开时的视角（换使用者、换孩子） */
  resetKey: string;
  /** 全图放不下时对准哪里 */
  target: Place | undefined;
  selected: Place | undefined;
  /** 远景里点了一下，点在星图的哪里 */
  onFarTap: (at: Point) => void;
  /** 视角每次变了都叫一次。flying：正飞着；moved：自己拖的、缩放的 */
  onView: (view: View, size: Size, how: { flying: boolean; moved: boolean }) => void;
}

export function useViewport(options: Options) {
  const svg = useRef<SVGSVGElement>(null);
  const group = useRef<SVGGElement>(null);
  const view = useRef<View>({ x: 0, y: 0, k: 1 });
  const size = useRef<Size>({ width: 0, height: 0 });
  /** opening：刚打开；fit：看全图；user：自己拖过缩过 */
  const mode = useRef<'opening' | 'fit' | 'user'>('opening');
  const latest = useRef(options);
  latest.current = options;
  const pointers = useRef(new Map<number, Pointer>());
  const dragged = useRef(false);
  /** 正在飞的那一次 */
  const flying = useRef<number | null>(null);
  /** 它要飞到哪 */
  const goal = useRef<View>({ x: 0, y: 0, k: 1 });

  const measure = () => {
    const { width, height } = svg.current!.getBoundingClientRect();
    return { width, height };
  };

  const draw = (next: View, moved = false) => {
    view.current = next;
    const { x, y, k } = next;
    group.current!.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(4)})`);
    const far = isFar(next);
    svg.current!.parentElement!.toggleAttribute('data-far', far);
    if (far) group.current!.style.setProperty('--far-star', farStar(next).toFixed(2));
    group.current!.style.setProperty('--theme-size', themeScale(next).toFixed(3));
    latest.current.onView(next, size.current, { flying: flying.current !== null, moved });
  };

  const stop = () => {
    if (flying.current === null) return;
    cancelAnimationFrame(flying.current);
    flying.current = null;
    svg.current?.parentElement?.removeAttribute('data-flying');
    // 停在半路：告诉外面不飞了
    if (svg.current) draw(view.current);
  };

  const apply = (next: View, moved = false) => {
    stop();
    draw(clampView(next, latest.current.content, size.current), moved);
  };

  /** 像镜头一样推过去；设备关了动态效果就直接到 */
  const fly = (next: View) => {
    stop();
    const to = clampView(next, latest.current.content, size.current);
    const from = view.current;
    goal.current = to;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || Math.hypot(to.x - from.x, to.y - from.y) + Math.abs(to.k - from.k) * 500 < 4) return draw(to);
    svg.current!.parentElement!.setAttribute('data-flying', '');
    const began = performance.now();
    const step = (now: number) => {
      const t = (now - began) / FLY_MS;
      if (t < 1) {
        flying.current = requestAnimationFrame(step);
        draw(flight(from, to, Math.max(0, t), size.current));
      } else {
        flying.current = null;
        svg.current!.parentElement!.removeAttribute('data-flying');
        draw(to);
      }
    };
    flying.current = requestAnimationFrame(step);
  };

  /** 去看一团，at 是一定要看得见的那个点 */
  const show = ({ at, frame }: Place) => {
    mode.current = 'user';
    fly(frameView(frame, at, latest.current.content, size.current));
  };

  /** 让这颗星看得见；太小看不清时先放大 */
  const reveal = (place: Place) => {
    // 正飞着就看飞到以后看不看得见，不看半路的样子
    const then = flying.current === null ? view.current : goal.current;
    if (isFar(then)) show(place);
    else if (!inView(place.at, then, size.current)) {
      mode.current = 'user';
      fly(centerOn(place.at, then.k, latest.current.content, size.current));
    }
  };

  /** 画面大小或星图大小变了 */
  const refit = () => {
    const before = size.current;
    size.current = measure();
    const { content, target, selected } = latest.current;
    if (!size.current.width || !size.current.height) return;
    if (mode.current === 'opening') apply(openingView(selected ?? target, content, size.current));
    else if (mode.current === 'fit') apply(fitView(content, size.current));
    else {
      const { x, y, k } = view.current;
      apply({ k, x: x + (size.current.width - before.width) / 2, y: y + (size.current.height - before.height) / 2 });
      if (selected && !isFar(view.current)) reveal(selected);
    }
  };

  useLayoutEffect(() => {
    mode.current = 'opening';
    refit();
  }, [options.resetKey]);

  useLayoutEffect(refit, [options.content]);

  useEffect(() => {
    const observer = new ResizeObserver(refit);
    observer.observe(svg.current!);
    return () => {
      observer.disconnect();
      stop();
    };
  }, []);

  useEffect(() => {
    if (options.selected) reveal(options.selected);
  }, [options.selected?.at.x, options.selected?.at.y]);

  const local = (x: number, y: number) => {
    const box = svg.current!.getBoundingClientRect();
    return { x: x - box.left, y: y - box.top };
  };

  const zoom = (factor: number, at = { x: size.current.width / 2, y: size.current.height / 2 }) => {
    mode.current = 'user';
    apply(zoomAt(view.current, factor, at.x, at.y, latest.current.content, size.current), true);
  };

  const pan = (dx: number, dy: number) => {
    mode.current = 'user';
    apply({ ...view.current, x: view.current.x + dx, y: view.current.y + dy }, true);
  };

  const span = () => {
    const [a, b] = [...pointers.current.values()] as [Pointer, Pointer];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, length: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  const release = (event: JSX.TargetedPointerEvent<SVGSVGElement>) => void pointers.current.delete(event.pointerId);

  const handlers = {
    onPointerDown(event: JSX.TargetedPointerEvent<SVGSVGElement>) {
      if (event.button !== 0) return;
      if (event.isPrimary) {
        pointers.current.clear();
        dragged.current = false;
      }
      stop();
      const { clientX: x, clientY: y } = event;
      pointers.current.set(event.pointerId, { x, y, startX: x, startY: y });
      if (pointers.current.size > 1) dragged.current = true;
    },
    onPointerMove(event: JSX.TargetedPointerEvent<SVGSVGElement>) {
      const pointer = pointers.current.get(event.pointerId);
      if (!pointer) return;
      const { clientX: x, clientY: y } = event;
      const count = pointers.current.size;
      if (count === 1) {
        if (!dragged.current && Math.hypot(x - pointer.startX, y - pointer.startY) <= TAP_SLOP) return;
        dragged.current = true;
        // 超过了才抓住指针：抓早了，点星星的 click 会落到整张图上
        event.currentTarget.setPointerCapture(event.pointerId);
        pan(x - pointer.x, y - pointer.y);
        Object.assign(pointer, { x, y });
      } else if (count === 2) {
        const before = span();
        Object.assign(pointer, { x, y });
        const after = span();
        pan(after.x - before.x, after.y - before.y);
        if (before.length) zoom(after.length / before.length, local(after.x, after.y));
      }
    },
    onPointerUp: release,
    onPointerCancel: release,
    // 按着拖到缩放按钮或面板上：抓住指针接着拖，不中断
    onPointerLeave(event: JSX.TargetedPointerEvent<SVGSVGElement>) {
      if (event.buttons === 0 || !pointers.current.has(event.pointerId)) return release(event);
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onWheel(event: JSX.TargetedWheelEvent<SVGSVGElement>) {
      event.preventDefault();
      zoom(Math.exp(-event.deltaY * 0.0015), local(event.clientX, event.clientY));
    },
    // 比星星的 click 晚执行：拖动只挡掉紧接着的这一次
    onClick(event: JSX.TargetedMouseEvent<SVGSVGElement>) {
      if (!dragged.current && isFar(view.current)) {
        const at = local(event.clientX, event.clientY);
        const { x, y, k } = view.current;
        latest.current.onFarTap({ x: (at.x - x) / k, y: (at.y - y) / k });
      }
      dragged.current = false;
    },
  };

  return {
    svg,
    group,
    handlers,
    /** 这次点击能不能打开星星：拖动带出来的不算；远景里看不清名字，先放大 */
    canOpen: () => !dragged.current && !isFar(view.current),
    zoom,
    fit() {
      mode.current = 'fit';
      fly(fitView(latest.current.content, size.current));
    },
    show,
    reveal,
    /** 按现在的视角再叫一次 onView：外面画的东西换了的时候用 */
    refresh: () => size.current.width > 0 && draw(view.current),
  };
}
