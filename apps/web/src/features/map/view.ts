// 星图的平移和缩放计算。view 是把星图坐标换到屏幕坐标：screen = x + 点 * k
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
/** 星图太高、画面太矮时（分屏、手机带面板），“全图”允许缩得比 0.3 更小，不然看不全 */
const MIN_FIT = 0.02;
/** 缩到比这还小，名字就看不清了，算远景：只看星星和册名，点一下放大 */
const FAR = 0.5;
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

export const centerOn = (point: { x: number; y: number }, k: number, content: Size, box: Size): View =>
  clampView({ k, x: box.width / 2 - (point.x + 40) * k, y: (box.height - BOTTOM) / 2 - point.y * k }, content, box);

/** 看得清名字、又尽量多看一些的缩放 */
const readScale = (content: Size, box: Size): number => between(box.width / content.width, 0.8, 1);

/** 打开时：看得清就显示全图，否则对准目标 */
export function openingView(target: { x: number; y: number } | undefined, content: Size, box: Size): View {
  if (fitScale(content, box) >= 0.8 || !target) return fitView(content, box);
  return centerOn(target, readScale(content, box), content, box);
}

export const isFar = ({ k }: View): boolean => k < FAR;

/** 远景里星星和册名要画大一些才看得见。star 是放大几倍，band 是册名的字号，都按星图坐标算 */
export const farSizes = ({ k }: View) => ({ star: between(7 / (23 * k), 1, 2.4), band: 13 / k });

/** 册名挤在一起时隔着写，at 是每个册名的高度，从下往上；返回写哪几个 */
export function spacedLabels(at: readonly number[], { k }: View): boolean[] {
  let last = Infinity;
  return at.map((y) => {
    const room = (last - y) * k >= 15;
    if (room) last = y;
    return room;
  });
}

/** 远景里点一下：放大到看得清，点的地方放在中间 */
export const zoomInto = (at: { x: number; y: number }, { x, y, k }: View, content: Size, box: Size): View => {
  const next = readScale(content, box);
  const [px, py] = [(at.x - x) / k, (at.y - y) / k];
  return clampView({ k: next, x: box.width / 2 - px * next, y: (box.height - BOTTOM) / 2 - py * next }, content, box);
};

/** 以屏幕上的 (cx, cy) 为中心缩放。全图比 0.3 还小时，最小可以缩回到全图 */
export function zoomAt({ x, y, k }: View, factor: number, cx: number, cy: number, content: Size, box: Size): View {
  const next = between(k * factor, Math.min(MIN_SCALE, k, fitScale(content, box)), MAX_SCALE);
  return { k: next, x: cx - ((cx - x) * next) / k, y: cy - ((cy - y) * next) / k };
}

/** 这个点是不是在看得舒服的范围里 */
export function inView(point: { x: number; y: number }, { x, y, k }: View, box: Size): boolean {
  const sx = x + point.x * k;
  const sy = y + point.y * k;
  return sx >= 24 && sx <= box.width - 60 && sy >= 24 && sy <= box.height - BOTTOM;
}
