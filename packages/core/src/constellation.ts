// 星座：一个单元的星星全点亮过，就连成一个图案。只从学习进度算出来，不另外存
import { byUnit, type BookProgress } from './books.ts';
import type { GraphNode } from './graph.ts';
import type { KidView } from './kid-view.ts';

type Spot = readonly [x: number, y: number];
type Line = readonly [from: number, to: number];

/** 图案画在 100×100 的格子里 */
export interface Shape {
  name: string;
  spots: readonly Spot[];
  lines: readonly Line[];
}

/** 把 0 到 count−1 依次连起来，首尾相接 */
const loop = (count: number): Line[] => Array.from({ length: count }, (_, i) => [i, (i + 1) % count]);

export const SHAPES: readonly Shape[] = [
  { name: '小鱼', spots: [[10, 50], [26, 34], [46, 28], [64, 37], [74, 50], [64, 63], [46, 72], [26, 66], [92, 32], [92, 68]], lines: [...loop(8), [4, 8], [8, 9], [9, 4]] },
  { name: '风筝', spots: [[50, 6], [76, 32], [50, 64], [24, 32], [50, 32], [58, 74], [46, 84], [56, 95]], lines: [...loop(4), [0, 4], [1, 4], [2, 4], [3, 4], [2, 5], [5, 6], [6, 7]] },
  { name: '勺子', spots: [[6, 28], [22, 24], [37, 34], [52, 44], [56, 68], [86, 72], [91, 44]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
  { name: '帆船', spots: [[50, 6], [82, 54], [50, 54], [22, 54], [10, 68], [50, 68], [90, 68], [74, 90], [26, 90]], lines: [[0, 1], [1, 2], [0, 2], [0, 3], [3, 2], [2, 5], [4, 5], [5, 6], [6, 7], [7, 8], [8, 4]] },
  { name: '雨伞', spots: [[50, 8], [24, 20], [8, 46], [29, 40], [50, 46], [71, 40], [92, 46], [76, 20], [50, 82], [40, 92], [30, 82]], lines: [...loop(8), [4, 8], [8, 9], [9, 10]] },
  { name: '房子', spots: [[50, 8], [90, 44], [76, 44], [76, 90], [58, 90], [58, 62], [42, 62], [42, 90], [24, 90], [24, 44], [10, 44]], lines: [...loop(11), [4, 7]] },
  { name: '皇冠', spots: [[10, 28], [30, 54], [50, 14], [70, 54], [90, 28], [82, 82], [50, 86], [18, 82]], lines: loop(8) },
  { name: '蝴蝶', spots: [[50, 28], [50, 52], [50, 78], [30, 10], [8, 24], [18, 50], [14, 74], [34, 90], [70, 10], [92, 24], [82, 50], [86, 74], [66, 90]], lines: [[0, 1], [1, 2], [0, 3], [3, 4], [4, 5], [5, 1], [1, 6], [6, 7], [7, 2], [0, 8], [8, 9], [9, 10], [10, 1], [1, 11], [11, 12], [12, 2]] },
  { name: '小兔', spots: [[33, 42], [24, 6], [45, 36], [55, 36], [76, 6], [67, 42], [80, 62], [68, 84], [50, 92], [32, 84], [20, 62]], lines: loop(11) },
  { name: '火箭', spots: [[50, 4], [66, 30], [66, 60], [86, 84], [62, 76], [50, 95], [38, 76], [14, 84], [34, 60], [34, 30]], lines: [...loop(10), [2, 8]] },
  { name: '小树', spots: [[50, 4], [70, 30], [60, 30], [80, 54], [66, 54], [90, 78], [57, 78], [57, 95], [43, 95], [43, 78], [10, 78], [34, 54], [20, 54], [40, 30], [30, 30]], lines: loop(15) },
  { name: '杯子', spots: [[14, 22], [68, 22], [66, 58], [64, 86], [20, 86], [90, 30], [87, 52]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [1, 5], [5, 6], [6, 2]] },
  { name: '钥匙', spots: [[6, 46], [16, 28], [36, 28], [46, 46], [36, 64], [16, 64], [72, 46], [94, 46], [72, 66], [94, 68]], lines: [...loop(6), [3, 6], [6, 7], [6, 8], [7, 9]] },
  { name: '蘑菇', spots: [[8, 54], [20, 26], [50, 8], [80, 26], [92, 54], [63, 54], [68, 90], [32, 90], [37, 54]], lines: [...loop(9), [8, 5]] },
  { name: '雪山', spots: [[4, 86], [30, 32], [44, 56], [54, 34], [64, 12], [73, 34], [96, 86], [64, 44]], lines: [...loop(7), [3, 7], [7, 5]] },
  { name: '小猫', spots: [[18, 8], [38, 30], [62, 30], [82, 8], [88, 56], [70, 82], [50, 90], [30, 82], [12, 56]], lines: loop(9) },
];

export interface Constellation {
  id: string;
  /** 课本单元的名字 */
  unit: string;
  shape: Shape;
  /** 这个单元的知识点，按先后 */
  nodes: GraphNode[];
  /** 还有几颗没点亮过 */
  left: number;
  finished: boolean;
}

/** 点亮过就算，以后该复习了也不收回 */
export const everLit = (view: Pick<KidView, 'star'>, id: string): boolean => ['lit', 'dim'].includes(view.star(id).state);

/** 一册书里每个单元的星座。没写单元的（自己加的）不成星座；相邻两册从不同的图案排起 */
export function constellations(book: BookProgress, view: Pick<KidView, 'star'>): Constellation[] {
  return byUnit(book.nodes)
    .filter(([unit]) => unit !== '')
    .map(([unit, nodes], i) => {
      const left = nodes.filter((node) => !everLit(view, node.id)).length;
      return { id: `${book.order}/${unit}`, unit, nodes, left, finished: left === 0, shape: SHAPES[(book.order * 7 + i) % SHAPES.length]! };
    });
}

export interface Drawn {
  /** star 是第几颗知识点的星；陪衬的小星是 null */
  spots: { x: number; y: number; star: number | null }[];
  lines: Line[];
}

/** 把 count 颗星放到图案上：星星少就隔开放，空出来的用小星陪衬；星星多就在最长的线中间加位置 */
export function drawShape({ spots, lines }: Shape, count: number): Drawn {
  const places: Spot[] = [...spots];
  const joined: Line[] = [...lines];
  while (places.length < count) {
    const length = ([from, to]: Line) => Math.hypot(places[from]![0] - places[to]![0], places[from]![1] - places[to]![1]);
    const longest = joined.reduce((best, line, i) => (length(line) > length(joined[best]!) ? i : best), 0);
    const [from, to] = joined[longest]!;
    places.push([(places[from]![0] + places[to]![0]) / 2, (places[from]![1] + places[to]![1]) / 2]);
    joined.splice(longest, 1, [from, places.length - 1], [places.length - 1, to]);
  }
  const taken = new Map(Array.from({ length: count }, (_, i) => [Math.floor((i * places.length) / count), i]));
  return { spots: places.map(([x, y], i) => ({ x, y, star: taken.get(i) ?? null })), lines: joined };
}
