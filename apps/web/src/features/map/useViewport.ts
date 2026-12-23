// 拖动、双指缩放、滚轮。只改 <g> 的 transform，不重新渲染星星
import type { Point } from '@kg/core';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { centerOn, clampView, farSizes, fitView, inView, isFar, openingView, spacedLabels, zoomAt, zoomInto, type Size, type View } from './view.ts';

/** 手指移动超过这么多像素就算拖动，不算点 */
const TAP_SLOP = 10;

interface Pointer {
  x: number;
  y: number;
  startX: number;
  startY: number;
}

interface Options {
  content: Size;
  /** 变了就回到打开时的视角（换使用者、换孩子） */
  resetKey: string;
  /** 全图放不下时对准哪里 */
  target: Point | undefined;
  selected: Point | undefined;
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

  const measure = () => {
    const { width, height } = svg.current!.getBoundingClientRect();
    return { width, height };
  };

  const apply = (next: View) => {
    view.current = clampView(next, latest.current.content, size.current);
    const { x, y, k } = view.current;
    group.current!.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(3)})`);
    const far = isFar(view.current);
    svg.current!.parentElement!.toggleAttribute('data-far', far);
    if (!far) return;
    const { star, band } = farSizes(view.current);
    group.current!.style.setProperty('--far-star', star.toFixed(2));
    group.current!.style.setProperty('--far-band', `${band.toFixed(1)}px`);
    const labels = [...group.current!.querySelectorAll('.band text')];
    spacedLabels(labels.map((label) => Number(label.getAttribute('y'))), view.current).forEach((shown, i) => labels[i]!.toggleAttribute('data-crowded', !shown));
  };

  const reveal = (point: Point) => {
    if (!inView(point, view.current, size.current)) apply(centerOn(point, view.current.k, latest.current.content, size.current));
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
      if (selected) reveal(selected);
    }
  };

  useLayoutEffect(() => {
    mode.current = 'opening';
    refit();
  }, [options.resetKey]);

  useLayoutEffect(refit, [options.content.width, options.content.height]);

  useEffect(() => {
    const observer = new ResizeObserver(refit);
    observer.observe(svg.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (options.selected) reveal(options.selected);
  }, [options.selected?.x, options.selected?.y]);

  const local = (x: number, y: number) => {
    const box = svg.current!.getBoundingClientRect();
    return { x: x - box.left, y: y - box.top };
  };

  const zoom = (factor: number, at = { x: size.current.width / 2, y: size.current.height / 2 }) => {
    mode.current = 'user';
    apply(zoomAt(view.current, factor, at.x, at.y, latest.current.content, size.current));
  };

  const pan = (dx: number, dy: number) => {
    mode.current = 'user';
    apply({ ...view.current, x: view.current.x + dx, y: view.current.y + dy });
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
        mode.current = 'user';
        apply(zoomInto(local(event.clientX, event.clientY), view.current, latest.current.content, size.current));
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
      apply(fitView(latest.current.content, size.current));
    },
    reveal,
  };
}
