import { bookOrder, type Graph } from './graph.ts';

export interface Point {
  x: number;
  y: number;
}

export interface StarMapLayout {
  width: number;
  height: number;
  /** 每颗星的圆心；名字写在右边 */
  stars: Map<string, Point>;
  /** 从前置到后续的枝条。中间的点是绕开别的星星的通道 */
  branches: { from: string; to: string; points: Point[] }[];
  /** 每一册占的范围，top 小于 bottom */
  bands: { grade: number; term: 1 | 2; top: number; bottom: number; labelY: number }[];
}

const ROW = 90;
const BAND_GAP = 16;
const GAP = 30;
/** 左边留给册名 */
const LEFT = 104;
const EDGE = 46;
/** 一行最多放几颗星 */
const PER_ROW = 6;

/** 估算名字的宽度：汉字 15，字母数字 9 */
export const labelWidth = (text: string): number => [...text].reduce((sum, c) => sum + (c.charCodeAt(0) < 256 ? 9 : 15), 0);

interface Cell {
  left: number;
  right: number;
  up: Cell[];
  down: Cell[];
  lane: boolean;
  index: number;
  offset: number;
  x: number;
  y: number;
}
const cell = (left: number, right: number, lane: boolean): Cell => ({ left, right, up: [], down: [], lane, index: 0, offset: 0, x: 0, y: 0 });
const average = (cells: Cell[], value: (c: Cell) => number) => cells.reduce((sum, c) => sum + value(c), 0) / cells.length;

/** 星图排版：按册分层，最早学的在最下面；长枝条走专门的通道，少交叉 */
export function layoutStarMap(graph: Graph, visible: readonly string[]): StarMapLayout {
  const shown = new Set(visible);
  const nodes = graph.nodes.filter((node) => shown.has(node.id));
  if (nodes.length === 0) return { width: 0, height: 0, stars: new Map(), branches: [], bands: [] };

  // 每颗星在第几行：同一册里，前置在前一行。一行满了就放到上一行，没写前置的多时不会排成一长条
  const row = new Map<string, number>();
  const bandRows: { grade: number; term: 1 | 2; first: number; last: number }[] = [];
  let depth = 0;
  for (const order of [...new Set(nodes.map((node) => bookOrder(node.book)))]) {
    const own = nodes.filter((node) => bookOrder(node.book) === order);
    let last = depth;
    const filled = new Map<number, number>();
    for (const node of own) {
      let r = Math.max(depth, ...node.requires.filter((id) => shown.has(id)).map((id) => row.get(id)! + 1));
      while ((filled.get(r) ?? 0) >= PER_ROW) r++;
      filled.set(r, (filled.get(r) ?? 0) + 1);
      row.set(node.id, r);
      last = Math.max(last, r);
    }
    bandRows.push({ grade: own[0]!.book.grade, term: own[0]!.book.term, first: depth, last });
    depth = last + 1;
  }

  let rows: Cell[][] = Array.from({ length: depth }, () => []);
  const cells = new Map<string, Cell>();
  for (const node of nodes) {
    const c = cell(26, 36 + labelWidth(node.title), false);
    cells.set(node.id, c);
    rows[row.get(node.id)!]!.push(c);
  }
  const chains: { from: string; to: string; chain: Cell[] }[] = [];
  for (const node of nodes) {
    for (const parent of node.requires) {
      if (!shown.has(parent)) continue;
      const chain = [cells.get(parent)!];
      for (let r = row.get(parent)! + 1; r < row.get(node.id)!; r++) {
        const lane = cell(4, 4, true);
        rows[r]!.push(lane);
        chain.push(lane);
      }
      chain.push(cells.get(node.id)!);
      for (let i = 1; i < chain.length; i++) {
        chain[i - 1]!.down.push(chain[i]!);
        chain[i]!.up.push(chain[i - 1]!);
      }
      chains.push({ from: parent, to: node.id, chain });
    }
  }

  // 反复按上下邻居的平均位置排序，留下交叉最少的一次
  const number = (cellsInRow: Cell[]) => cellsInRow.forEach((c, i) => (c.index = i));
  const crossings = () => {
    let count = 0;
    for (const r of rows) {
      const lines = r.flatMap((c) => c.down.map((d) => [c.index, d.index] as const));
      for (let i = 0; i < lines.length; i++) {
        for (let j = i + 1; j < lines.length; j++) if ((lines[i]![0] - lines[j]![0]) * (lines[i]![1] - lines[j]![1]) < 0) count++;
      }
    }
    return count;
  };
  rows.forEach(number);
  let best = crossings();
  let kept = rows.map((r) => [...r]);
  for (let pass = 0; pass < 16 && best > 0; pass++) {
    const downward = pass % 2 === 0;
    for (const r of downward ? rows : [...rows].reverse()) {
      const key = new Map(r.map((c) => {
        const near = downward ? c.up : c.down;
        return [c, near.length ? average(near, (n) => n.index) : c.index];
      }));
      r.sort((a, b) => key.get(a)! - key.get(b)!);
      number(r);
    }
    const count = crossings();
    if (count < best) {
      best = count;
      kept = rows.map((r) => [...r]);
    }
  }
  rows = kept;
  rows.forEach(number);

  // 每一行尽量靠近上下邻居的平均位置，同时不重叠
  const place = (r: Cell[]) => {
    const blocks: { sum: number; count: number; start: number }[] = [];
    let offset = 0;
    r.forEach((c, i) => {
      if (i > 0) offset += r[i - 1]!.right + c.left + GAP;
      c.offset = offset;
      const near = [...c.up, ...c.down];
      let block = { sum: (near.length ? average(near, (n) => n.x) : 0) - offset, count: 1, start: i };
      for (let last = blocks.at(-1); last && last.sum / last.count >= block.sum / block.count; last = blocks.at(-1)) {
        blocks.pop();
        block = { sum: last.sum + block.sum, count: last.count + block.count, start: last.start };
      }
      blocks.push(block);
    });
    blocks.forEach((block, i) => {
      const end = blocks[i + 1]?.start ?? r.length;
      for (let j = block.start; j < end; j++) r[j]!.x = block.sum / block.count + r[j]!.offset;
    });
  };
  for (let pass = 0; pass < 40; pass++) (pass % 2 ? [...rows].reverse() : rows).forEach(place);

  const all = rows.flat();
  const min = Math.min(...all.map((c) => c.x - c.left));
  const max = Math.max(...all.map((c) => c.x + c.right));
  const bandOf = (r: number) => bandRows.findIndex((band) => r >= band.first && r <= band.last);
  const height = EDGE * 2 + (depth - 1) * ROW + (bandRows.length - 1) * BAND_GAP;
  // 从下往上长：第 0 行在最下面
  const rowY = (r: number) => height - EDGE - r * ROW - bandOf(r) * BAND_GAP;
  rows.forEach((r, i) => r.forEach((c) => {
    c.x = Math.round(c.x - min + LEFT);
    c.y = rowY(i);
  }));
  const point = ({ x, y }: Cell): Point => ({ x, y });
  return {
    width: Math.ceil(max - min) + LEFT + 20,
    height,
    stars: new Map([...cells].map(([id, c]) => [id, point(c)])),
    branches: chains.map(({ from, to, chain }) => ({ from, to, points: chain.map(point) })),
    bands: bandRows.map(({ grade, term, first, last }) => ({
      grade, term, labelY: rowY(first), bottom: rowY(first) + (ROW + BAND_GAP) / 2, top: rowY(last) - (ROW + BAND_GAP) / 2,
    })),
  };
}
