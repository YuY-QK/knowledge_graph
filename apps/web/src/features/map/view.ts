// 星图的平移和缩放计算。view 是把星图坐标换到屏幕坐标：screen = x + 点 * k
import type { Box, Point } from '@kg/core';

export interface View {
  x: number;
  y: number;
  k: number;
}
export interface Size {
  width: number;
  height: number;
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 2.5;
/** 星图太大、画面太小时（分屏、手机带面板），“全图”允许缩得比 0.3 更小，不然看不全 */
const MIN_FIT = 0.02;
/** 缩到比这还小，星星的名字就看不清了，算远景：只看星星和主题名，点一下放大 */
const FAR = 0.5;
/** 名字的字号是 15，最小缩到这么多还有 14 */
const READ = 0.94;
/** 下边留给缩放按钮 */
const BOTTOM = 68;

const between = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 限制拖动范围：比画面小就居中，比画面大就不能拖出边 */
export function clampView({ x, y, k }: View, content: Size, box: Size): View {
  const axis = (at: number, size: number, room: number) => (size <= room ? (room - size) / 2 : between(at, room - size, 0));
  return { k, x: axis(x, content.width * k, box.width), y: axis(y, content.height * k, box.height - BOTTOM) };
}

/** 全图能用的缩放，不超过 1.2 倍 */
export const fitScale = (content: Size, box: Size): number =>
  between(Math.min(box.width / content.width, (box.height - BOTTOM) / content.height), MIN_FIT, 1.2);

export const fitView = (content: Size, box: Size): View => clampView({ x: 0, y: 0, k: fitScale(content, box) }, content, box);

export const centerOn = (point: Point, k: number, content: Size, box: Size): View =>
  clampView({ k, x: box.width / 2 - point.x * k, y: (box.height - BOTTOM) / 2 - (point.y + 12) * k }, content, box);

/** 看一团：看得清名字，又尽量整团都在画面里；放不下的方向对准 at */
export function frameView(frame: Box, at: Point, content: Size, box: Size): View {
  const room = { width: box.width - 24, height: box.height - BOTTOM - 16 };
  const size = { width: frame.right - frame.left, height: frame.bottom - frame.top };
  const k = between(Math.min(room.width / size.width, room.height / size.height), READ, 1.1);
  const middle = {
    x: size.width * k <= room.width ? (frame.left + frame.right) / 2 : at.x,
    y: size.height * k <= room.height ? (frame.top + frame.bottom) / 2 - 12 : at.y,
  };
  return centerOn(middle, k, content, box);
}

/** 打开时：看得清就显示全图，否则看目标所在的那一团 */
export function openingView(target: { at: Point; frame: Box } | undefined, content: Size, box: Size): View {
  if (fitScale(content, box) >= READ || !target) return fitView(content, box);
  return frameView(target.frame, target.at, content, box);
}

export const isFar = ({ k }: View): boolean => k < FAR;

/** 远景里星星要画大几倍才看得见 */
export const farStar = ({ k }: View): number => between(6 / (23 * k), 1, 2.4);

/** 主题名字的字号是 22，缩小以后在屏幕上至少还有 15 */
export const themeScale = ({ k }: View): number => Math.max(1, 15 / (22 * k));

/** 哪些主题名挤在一起了，不写。大的一团先占地方 */
export function crowdedThemes(themes: readonly { at: Point; half: number; count: number }[], view: View): Set<number> {
  const scale = themeScale(view) * view.k;
  const kept: number[] = [];
  const crowded = new Set<number>();
  const order = themes.map((_, i) => i).sort((a, b) => themes[b]!.count - themes[a]!.count);
  for (const i of order) {
    const { at, half } = themes[i]!;
    const hits = kept.some((j) => {
      const other = themes[j]!;
      return Math.abs(at.x - other.at.x) * view.k < (half + other.half) * scale + 2 && Math.abs(at.y - other.at.y) * view.k < 46 * scale;
    });
    if (hits) crowded.add(i);
    else kept.push(i);
  }
  return crowded;
}

/** 以屏幕上的 (cx, cy) 为中心缩放。全图比 0.3 还小时，最小可以缩回到全图 */
export function zoomAt({ x, y, k }: View, factor: number, cx: number, cy: number, content: Size, box: Size): View {
  const next = between(k * factor, Math.min(MIN_SCALE, k, fitScale(content, box)), MAX_SCALE);
  return { k: next, x: cx - ((cx - x) * next) / k, y: cy - ((cy - y) * next) / k };
}

/** 从一个视角飞到另一个，走了 t（0 到 1）时在哪：一边移一边缩，像镜头推过去 */
export function flight(from: View, to: View, t: number, box: Size): View {
  const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  const middle = ({ x, y, k }: View) => ({ x: (box.width / 2 - x) / k, y: (box.height / 2 - y) / k });
  const [a, b] = [middle(from), middle(to)];
  const k = from.k * (to.k / from.k) ** eased;
  // 缩放时按 1/k 走，画面里不动的那个点才真的不动
  const part = Math.abs(to.k / from.k - 1) < 0.01 ? eased : (1 / k - 1 / from.k) / (1 / to.k - 1 / from.k);
  return { k, x: box.width / 2 - (a.x + (b.x - a.x) * part) * k, y: box.height / 2 - (a.y + (b.y - a.y) * part) * k };
}

/** 这个点是不是在看得舒服的范围里 */
export function inView(point: Point, { x, y, k }: View, box: Size): boolean {
  const sx = x + point.x * k;
  const sy = y + point.y * k;
  return sx >= 40 && sx <= box.width - 40 && sy >= 24 && sy <= box.height - BOTTOM - 40;
}

/** 画面边上的指路牌：有关系的星在画面外时，写着它的名字，箭头指着它的方向 */
export interface EdgeSign {
  side: 'left' | 'right';
  /** 从上面数，中心在哪 */
  y: number;
  /** 箭头朝哪，0 是朝右，顺时针 */
  turn: number;
}
/** 一块指路牌占的高度 */
const SIGN = 46;
/** 上面留给图例 */
const TOP = 34;

/** 每个目标的指路牌放哪；看得见的、放不下的是 null。排在前面的先占地方 */
export function edgeSigns(targets: readonly Point[], from: Point, view: View, box: Size): (EdgeSign | null)[] {
  const screen = ({ x, y }: Point): Point => ({ x: view.x + x * view.k, y: view.y + y * view.k });
  const low = box.height - BOTTOM - SIGN / 2;
  const high = TOP + SIGN / 2;
  const room = Math.max(0, Math.floor((low - high) / SIGN) + 1);
  const start = screen(from);
  const anchor = { x: between(start.x, 20, box.width - 20), y: between(start.y, high, low) };
  const signs: (EdgeSign | null)[] = targets.map(() => null);
  const used: Record<EdgeSign['side'], number[]> = { left: [], right: [] };
  targets.forEach((target, i) => {
    const at = screen(target);
    if (at.x >= 16 && at.x <= box.width - 16 && at.y >= 10 && at.y <= box.height - BOTTOM) return;
    const [dx, dy] = [at.x - anchor.x, at.y - anchor.y];
    let side: EdgeSign['side'] = dx < 0 ? 'left' : 'right';
    if (used[side].length >= room) side = side === 'left' ? 'right' : 'left';
    if (used[side].length >= room) return;
    const reach = Math.abs(dx) < 1 ? Infinity : ((dx < 0 ? anchor.x : box.width - anchor.x) / Math.abs(dx)) * dy;
    used[side].push(i);
    signs[i] = { side, y: between(anchor.y + (Number.isFinite(reach) ? reach : Math.sign(dy) * box.height), high, low), turn: Math.round((Math.atan2(dy, dx) * 180) / Math.PI) };
  });
  // 同一边的按高低排开，不叠在一起
  for (const all of Object.values(used)) {
    all.sort((a, b) => signs[a]!.y - signs[b]!.y);
    all.forEach((i, n) => (signs[i]!.y = Math.max(signs[i]!.y, n ? signs[all[n - 1]!]!.y + SIGN : high)));
    for (let n = all.length - 1; n >= 0; n--) signs[all[n]!]!.y = Math.min(signs[all[n]!]!.y, n < all.length - 1 ? signs[all[n + 1]!]!.y - SIGN : low);
  }
  return signs;
}
