// 联想图的摆法：中间一颗，往外几组，每组再往外散开。同样的内容摆出来总是一样
import { labelWidth, type Point } from './layout.ts';

export interface RadialGroup {
  /** 这一组有哪些，按从上到下的先后 */
  leaves: readonly { id: string; title: string }[];
  /** 固定放哪一边；不写就放到少的那边 */
  side?: 'left' | 'right';
}

export interface RadialLeaf extends Point {
  id: string;
  left: boolean;
}
export interface RadialPlace extends Point {
  left: boolean;
  leaves: RadialLeaf[];
}

export interface RadialLayout {
  width: number;
  height: number;
  center: Point;
  /** 和传进来的几组一一对应 */
  groups: RadialPlace[];
  /** 两圈轨道的横半径和竖半径 */
  orbits: { rx: number; ry: number }[];
}

/** 相邻两个的行距：名字可能有两行 */
const ROW = 50;
/** 两组之间多留的 */
const GAP = 26;
/** 一组的名字离中心多远 */
const HUB = 122;
/** 外圈：最上最下的离中心近，中间的远，看上去是个圆 */
const NEAR = 214;
const FAR = 272;
/** 相邻两个一里一外错开 */
const STEP = 12;
/** 名字以外，星星和边上留的 */
const ROOM = 54;
/** 一行最多几个字这么宽，再长就折成两行 */
const LINE = 9 * 15;

/** 长的名字折成两行：尽量在标点后面断开，不行就从中间断 */
export function foldLabel(text: string, line = LINE): string[] {
  if (labelWidth(text) <= line) return [text];
  const all = [...text];
  const cost = (at: number) => {
    const [a, b] = [labelWidth(all.slice(0, at).join('')), labelWidth(all.slice(at).join(''))];
    const word = /[A-Za-z0-9～]/.test(all[at - 1]!) && /[A-Za-z0-9～]/.test(all[at]!);
    return Math.max(a, b) - (/[、，）的和与]/.test(all[at - 1]!) ? 40 : 0) + (/[、，）”]/.test(all[at]!) || word ? 500 : 0);
  };
  const at = all.slice(1).reduce((best, _, i) => (cost(i + 1) < cost(best) ? i + 1 : best), 1);
  return [all.slice(0, at).join(''), all.slice(at).join('')];
}

/** row 是行距，名字都短的可以密一点，但不能小于 44，不然点不准 */
export function layoutRadial(groups: readonly RadialGroup[], row = ROW): RadialLayout {
  const sides: { left: number[]; right: number[] } = { left: [], right: [] };
  const load = { left: 0, right: 0 };
  // 先放固定的，再把其余的放到少的那边
  const put = (i: number, side: 'left' | 'right') => {
    sides[side].push(i);
    load[side] += groups[i]!.leaves.length * row + GAP;
  };
  groups.forEach(({ side }, i) => side && put(i, side));
  groups.forEach(({ side }, i) => side || put(i, load.left < load.right ? 'left' : 'right'));

  const tall = Math.max(load.left, load.right, 340);
  const ry = tall / 2 + 30;
  const places: RadialPlace[] = groups.map(() => ({ x: 0, y: 0, left: false, leaves: [] }));
  const wide = { left: HUB + 90, right: HUB + 90 };
  for (const side of ['left', 'right'] as const) {
    const sign = side === 'left' ? -1 : 1;
    let y = -(load[side] - GAP) / 2;
    let turn = 0;
    for (const i of sides[side]) {
      const { leaves } = groups[i]!;
      const first = y;
      const placed = leaves.map(({ id, title }): RadialLeaf => {
        const at = y + row / 2;
        y += row;
        const out = NEAR + (FAR - NEAR) * Math.sqrt(Math.max(0, 1 - (at / ry) ** 2)) + (turn++ % 2 ? STEP : -STEP);
        wide[side] = Math.max(wide[side], out + ROOM + Math.max(...foldLabel(title).map(labelWidth)));
        return { id, x: sign * out, y: at, left: side === 'left' };
      });
      places[i] = { x: sign * HUB, y: (first + y) / 2, left: side === 'left', leaves: placed };
      y += GAP;
    }
  }
  const center = { x: wide.left, y: ry + 20 };
  const move = <T extends Point>(point: T): T => ({ ...point, x: point.x + center.x, y: point.y + center.y });
  return {
    width: wide.left + wide.right,
    height: 2 * center.y,
    center,
    groups: places.map((place) => ({ ...move(place), leaves: place.leaves.map(move) })),
    orbits: [{ rx: HUB, ry: Math.min(ry * 0.62, 190) }, { rx: FAR, ry }],
  };
}
