// 星图的摆法：一个主题一团星，从中间散开。自带的星星位置是事先算好、固定的，家长加的找空位放
import type { Graph, GraphNode } from './graph.ts';

export interface Point {
  x: number;
  y: number;
}
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

type Spot = readonly [x: number, y: number];

/** 一科的主题：每颗星住在哪一团，和哪些星还有关系 */
export interface ThemesDoc {
  areas: readonly { area: string; themes: readonly { name: string; nodes: readonly string[] }[] }[];
  /** 家长加的知识点按名字里的词归，从上往下，先认到的算 */
  words: readonly (readonly [theme: string, words: readonly string[]])[];
  /** 没有先后，但讲到一起去的两颗，如“分数乘整数”和“乘法的初步认识” */
  kin: readonly (readonly [string, string])[];
  /** 同一件事隔了一两年再学一次、学得更深，[先学的, 后学的]，如三年级和五年级的分数比大小 */
  again: readonly (readonly [string, string])[];
}
/** 自带的星星和主题名字摆在哪，由 scripts/star-map.mjs 算好 */
export interface SpotsDoc {
  themes: Readonly<Record<string, Spot>>;
  stars: Readonly<Record<string, Spot>>;
}

export interface MapTheme {
  name: string;
  /** 第几大块，同一块的颜色一样 */
  area: number;
  /** 名字写在哪，星星从这里散开 */
  at: Point;
  /** 整团占的地方，名字也算在内 */
  box: Box;
  nodes: string[];
  /** 从名字直接连出去的：在这一团里没有要先会的 */
  roots: string[];
}

export interface Pair {
  from: string;
  to: string;
}

export interface StarMapLayout {
  width: number;
  height: number;
  stars: Map<string, Point>;
  /** 按归类表的先后 */
  themes: MapTheme[];
  /** 一颗星住在哪一团 */
  themeOf: Map<string, MapTheme>;
  /** 从要先会的连到后学的；across 是连到别的一团去的 */
  branches: { from: string; to: string; across: boolean }[];
  /** 没有先后的关系 */
  kin: Pair[];
  /** 再学一次的，从先学的到后学的 */
  again: Pair[];
}

/** 归不进哪一团的放这里 */
export const OTHER_THEME = '其他';
/** 四边留的空 */
const EDGE = 60;
/** 名字一行最宽：8 个汉字 */
const LINE = 8 * 15;
/** 名字的行高 */
export const NAME_ROW = 18;
/** 名字第一行离星星中心多远 */
export const NAME_TOP = 44;

/** 估算名字的宽度：汉字 15，字母数字 9 */
export const labelWidth = (text: string): number => [...text].reduce((sum, c) => sum + (c.charCodeAt(0) < 256 ? 9 : 15), 0);

/** 长的名字折成两行：尽量在标点后面断开，不行就从中间断 */
export function foldLabel(text: string, line = LINE): string[] {
  if (labelWidth(text) <= line) return [text];
  const all = [...text];
  const cost = (at: number) => {
    const [a, b] = [labelWidth(all.slice(0, at).join('')), labelWidth(all.slice(at).join(''))];
    const word = /[A-Za-z0-9～]/.test(all[at - 1]!) && /[A-Za-z0-9～]/.test(all[at]!);
    return Math.max(a, b) - (/[、，）的和与]/.test(all[at - 1]!) ? 40 : 0) + (/[、，）”？]/.test(all[at]!) || word ? 500 : 0);
  };
  const at = all.slice(1).reduce((best, _, i) => (cost(i + 1) < cost(best) ? i + 1 : best), 1);
  return [all.slice(0, at).join('').trim(), all.slice(at).join('').trim()];
}

/** 一颗星连名字占的地方，相对星星中心 */
export function starBox(title: string): Box {
  const lines = foldLabel(title);
  const half = Math.max(30, Math.max(...lines.map(labelWidth)) / 2 + 4);
  return { left: -half, right: half, top: -28, bottom: NAME_TOP + (lines.length - 1) * NAME_ROW + 6 };
}
/** 主题名字占的地方，相对它的中心：字号 22，下面一行写亮了几颗 */
export const themeBox = (name: string): Box => {
  const half = (labelWidth(name) * 22) / 15 / 2 + 8;
  return { left: -half, right: half, top: -24, bottom: 30 };
};
export const shiftBox = ({ left, right, top, bottom }: Box, { x, y }: Point): Box => ({ left: left + x, right: right + x, top: top + y, bottom: bottom + y });
const touching = (a: Box, b: Box, gap: number) => a.left - gap < b.right && b.left - gap < a.right && a.top - gap < b.bottom && b.top - gap < a.bottom;
const around = (boxes: readonly Box[]): Box => ({
  left: Math.min(...boxes.map(({ left }) => left)), right: Math.max(...boxes.map(({ right }) => right)),
  top: Math.min(...boxes.map(({ top }) => top)), bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
});

/** 自带的知识点在资料里的编号：家长以前自己加过同一个的，现在用的是那时的编号 */
const docId = (node: GraphNode) => node.twinOf ?? node.id;

/** 每颗星住在哪一团。自带的照归类表；家长加的先看名字，再看要先会的住在哪，再看单元名 */
export function sortHomes(graph: Graph, { areas, words }: ThemesDoc): Map<string, string> {
  const listed = new Map(areas.flatMap(({ themes }) => themes.flatMap(({ name, nodes }) => nodes.map((id) => [id, name] as const))));
  const read = (text: string | undefined) => (text ? words.find(([, all]) => all.some((word) => text.includes(word)))?.[0] : undefined);
  const homes = new Map<string, string>();
  // 要先会的排在前面，轮到这一颗时它们已经有家了
  for (const node of graph.nodes) {
    const near = node.requires.map((id) => homes.get(id)).find((home) => home !== undefined && home !== OTHER_THEME);
    homes.set(node.id, listed.get(docId(node)) ?? read(node.title) ?? near ?? read(node.book.unit) ?? OTHER_THEME);
  }
  return homes;
}

/** 从 start 往外一圈圈找，第一个不挤着别人的位置 */
function freeSpot(start: Point, own: Box, taken: readonly Box[]): Point {
  for (let step = 1; ; step++) {
    // 黄金角：每一步换个方向，慢慢往外
    const [angle, far] = [step * 2.39996, 70 + 13 * Math.sqrt(step) * 2];
    const at = { x: Math.round(start.x + Math.cos(angle) * far), y: Math.round(start.y + Math.sin(angle) * far) };
    const box = shiftBox(own, at);
    if (!taken.some((other) => touching(box, other, 10))) return at;
  }
}

/** 有固定位置的照着放，其余的（家长加的）放到同一团的空位。先放好的不会因为后来加的挪动 */
export function placeStars(graph: Graph, doc: ThemesDoc, spots: SpotsDoc): { homes: Map<string, string>; themes: Map<string, Point>; stars: Map<string, Point> } {
  const homes = sortHomes(graph, doc);
  const point = ([x, y]: Spot): Point => ({ x, y });
  const themes = new Map(Object.entries(spots.themes).map(([name, spot]) => [name, point(spot)]));
  const stars = new Map<string, Point>();
  const taken = [...themes].map(([name, at]) => shiftBox(themeBox(name), at));
  const put = (node: GraphNode, at: Point) => {
    stars.set(node.id, at);
    taken.push(shiftBox(starBox(node.title), at));
  };
  const waiting: GraphNode[] = [];
  for (const node of graph.nodes) {
    const spot = spots.stars[docId(node)];
    if (spot) put(node, point(spot));
    else waiting.push(node);
  }
  for (const node of waiting) {
    const home = homes.get(node.id)!;
    if (!themes.has(home)) {
      // 新的一团放在最下面
      const all = taken.length ? around(taken) : { left: 0, right: 0, top: 0, bottom: 0 };
      const at = { x: Math.round((all.left + all.right) / 2), y: Math.round(all.bottom + 200) };
      themes.set(home, at);
      taken.push(shiftBox(themeBox(home), at));
    }
    const near = node.requires.find((id) => homes.get(id) === home && stars.has(id));
    put(node, freeSpot(near ? stars.get(near)! : themes.get(home)!, starBox(node.title), taken));
  }
  return { homes, themes, stars };
}

/** 排好整张星图。同样的内容排出来总是一样 */
export function layoutStarMap(graph: Graph, doc: ThemesDoc, spots: SpotsDoc): StarMapLayout {
  const placed = placeStars(graph, doc, spots);
  const listed = doc.areas.flatMap(({ themes }, area) => themes.map(({ name }) => ({ name, area })));
  const themes: MapTheme[] = [];
  const themeOf = new Map<string, MapTheme>();
  for (const { name, area } of [...listed, { name: OTHER_THEME, area: doc.areas.length }]) {
    const nodes = graph.nodes.filter(({ id }) => placed.homes.get(id) === name);
    if (nodes.length === 0) continue;
    const at = placed.themes.get(name)!;
    const box = around([shiftBox(themeBox(name), at), ...nodes.map(({ id, title }) => shiftBox(starBox(title), placed.stars.get(id)!))]);
    const theme: MapTheme = { name, area, at, box, nodes: nodes.map(({ id }) => id), roots: [] };
    theme.roots = nodes.filter(({ requires }) => !requires.some((id) => placed.homes.get(id) === name)).map(({ id }) => id);
    themes.push(theme);
    nodes.forEach(({ id }) => themeOf.set(id, theme));
  }
  const all = themes.length ? around(themes.map(({ box }) => box)) : { left: EDGE, right: EDGE, top: EDGE, bottom: EDGE };
  const move = { x: Math.round(EDGE - all.left), y: Math.round(EDGE - all.top) };
  const moved = ({ x, y }: Point): Point => ({ x: x + move.x, y: y + move.y });
  for (const theme of themes) Object.assign(theme, { at: moved(theme.at), box: shiftBox(theme.box, move) });
  const now = (id: string) => graph.idOf.get(id) ?? id;
  /** 已经连成“要先会”的不再说一遍 */
  const pairs = (list: ThemesDoc['kin']): Pair[] =>
    list
      .map(([from, to]) => ({ from: now(from), to: now(to) }))
      .filter(({ from, to }) => themeOf.has(from) && themeOf.has(to) && !graph.byId.get(from)!.requires.includes(to) && !graph.byId.get(to)!.requires.includes(from));
  return {
    width: Math.ceil(all.right - all.left) + 2 * EDGE,
    height: Math.ceil(all.bottom - all.top) + 2 * EDGE,
    stars: new Map([...placed.stars].map(([id, at]) => [id, moved(at)])),
    themes,
    themeOf,
    branches: graph.nodes.flatMap((node) => node.requires.filter((id) => themeOf.has(id)).map((from) => ({ from, to: node.id, across: themeOf.get(from) !== themeOf.get(node.id) }))),
    kin: pairs(doc.kin),
    again: pairs(doc.again),
  };
}
