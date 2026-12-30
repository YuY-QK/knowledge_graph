/*
 * 判手写的一笔对不对：位置、方向、形状、长短都差不多才算。只判笔画和笔顺，不判写得好不好看。
 *
 * 判法取自 Hanzi Writer 3.7.3（https://hanziwriter.org），改写成 TypeScript。
 * MIT License, Copyright (c) 2014 David Chanin。许可原文见 apps/web/public/licenses.txt。
 * 自己加的：判之前先把笔迹抹平，免得手抖误判；说出错在哪。
 *
 * 坐标照笔画资料：1024 × 1024 的格子，y 朝上，最上面是 900，最下面是 -124。
 */

export type InkPoint = readonly [x: number, y: number];

/** 一个字的笔画，按笔顺。strokes 是每一笔的轮廓，medians 是每一笔的中线，从起笔到收笔 */
export interface StrokeData {
  strokes: readonly string[];
  medians: readonly (readonly InkPoint[])[];
}

/** 写对了；方向反了；写成了后面的某一笔；对不上 */
export type InkVerdict = 'ok' | 'back' | 'early' | 'off';

/** 越大越松。2026-12-30 用户在 iPad 上试写后定的 */
export const INK_LOOSE = 1.3;
/** 短于这么多的是手指碰了一下，不算一笔 */
export const INK_SHORTEST = 20;

/** 画在格子里的位置（左上角是 0，0）换成笔画资料的坐标 */
export const inkPoint = (x: number, y: number, size: number): InkPoint => [Math.round((x / size) * 1024), Math.round(900 - (y / size) * 1024)];

const far = (a: InkPoint, b: InkPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const average = (all: readonly number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;
export const inkLength = (line: readonly InkPoint[]): number => line.reduce((sum, point, i) => (i === 0 ? 0 : sum + far(point, line[i - 1]!)), 0);
const distinct = (line: readonly InkPoint[]) => line.filter((point, i) => i === 0 || far(point, line[i - 1]!) > 0);

/** 沿着这条线，每隔一样远取一个点，一共 count 个 */
function evenly(line: readonly InkPoint[], count: number): InkPoint[] {
  const gap = inkLength(line) / (count - 1);
  const result: InkPoint[] = [line[0]!];
  let [at, next] = [line[0]!, 1];
  let need = gap;
  while (result.length < count - 1 && next < line.length) {
    const to = line[next]!;
    const step = far(at, to);
    if (step < need) {
      need -= step;
      at = to;
      next++;
    } else {
      const share = need / step;
      at = [at[0] + (to[0] - at[0]) * share, at[1] + (to[1] - at[1]) * share];
      result.push(at);
      need = gap;
    }
  }
  while (result.length < count) result.push(line.at(-1)!);
  return result;
}

/** 抹平手抖：每隔一小段取一个点，再和左右两点取平均。头尾不动 */
function smooth(drawn: readonly InkPoint[]): InkPoint[] {
  const clean = distinct(drawn);
  if (clean.length < 3) return clean;
  let line = evenly(clean, Math.max(4, Math.min(40, Math.round(inkLength(clean) / 25))));
  for (let round = 0; round < 2; round++) {
    line = line.map((point, i): InkPoint => {
      const [before, after] = [line[i - 1], line[i + 1]];
      return before && after ? [(before[0] + point[0] + after[0]) / 3, (before[1] + point[1] + after[1]) / 3] : point;
    });
  }
  return distinct(line);
}

const steps = (line: readonly InkPoint[]): InkPoint[] => line.slice(1).map((point, i): InkPoint => [point[0] - line[i]![0], point[1] - line[i]![1]]);
const cosine = (a: InkPoint, b: InkPoint) => (a[0] * b[0] + a[1] * b[1]) / Math.hypot(...a) / Math.hypot(...b);

/** 挪到中间、缩放成一样大，再切成小段，只比形状 */
function normal(line: readonly InkPoint[]): InkPoint[] {
  const points = evenly(line, 30);
  const [x, y] = [average(points.map((point) => point[0])), average(points.map((point) => point[1]))];
  const moved = points.map((point): InkPoint => [point[0] - x, point[1] - y]);
  const size = Math.sqrt(average([moved[0]!, moved.at(-1)!].map((point) => point[0] ** 2 + point[1] ** 2)));
  const scaled = moved.map((point): InkPoint => [point[0] / size, point[1] / size]);
  return scaled.flatMap((point, i) => {
    const from = scaled[i - 1];
    if (!from) return [point];
    const parts = Math.max(1, Math.ceil(far(from, point) / 0.05));
    return Array.from({ length: parts }, (_, k): InkPoint => [from[0] + ((point[0] - from[0]) * (k + 1)) / parts, from[1] + ((point[1] - from[1]) * (k + 1)) / parts]);
  });
}

/** 两条线形状差多少（离散的弗雷歇距离） */
function apart(a: readonly InkPoint[], b: readonly InkPoint[]): number {
  let before: number[] = [];
  for (const point of a) {
    const now: number[] = [];
    b.forEach((other, j) => {
      const reach = Math.min(before[j] ?? Infinity, before[j - 1] ?? Infinity, now[j - 1] ?? Infinity);
      now.push(Math.max(reach === Infinity ? 0 : reach, far(point, other)));
    });
    before = now;
  }
  return before.at(-1)!;
}

const TURNS = [Math.PI / 16, Math.PI / 32, 0, -Math.PI / 32, -Math.PI / 16];
/** 稍微歪一点也行：转几个小角度，取最像的 */
function sameShape(line: readonly InkPoint[], median: readonly InkPoint[], loose: number): boolean {
  const [mine, right] = [normal(line), normal(median)];
  return TURNS.some((turn) => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return apart(mine, right.map(([x, y]): InkPoint => [cos * x - sin * y, sin * x + cos * y])) <= 0.4 * loose;
  });
}

/** 离这一笔平均多远 */
const away = (line: readonly InkPoint[], median: readonly InkPoint[]) => average(line.map((point) => Math.min(...median.map((one) => far(point, one)))));

function matches(line: readonly InkPoint[], median: readonly InkPoint[], first: boolean, loose: number): boolean {
  if (away(line, median) > 350 * (first ? 1 : 0.5) * loose) return false;
  if (far(line[0]!, median[0]!) > 250 * loose || far(line.at(-1)!, median.at(-1)!) > 250 * loose) return false;
  const ways = steps(median);
  if (average(steps(line).map((step) => Math.max(...ways.map((way) => cosine(way, step))))) <= 0) return false;
  if ((loose * (inkLength(line) + 25)) / (inkLength(median) + 25) < 0.35) return false;
  return sameShape(line, median, loose);
}

/** 判第 index 笔（从 0 数）写得对不对 */
export function judgeStroke(drawn: readonly InkPoint[], { medians }: Pick<StrokeData, 'medians'>, index: number, loose = INK_LOOSE): InkVerdict {
  const line = smooth(drawn);
  if (line.length < 2) return 'off';
  const fits = (at: number, own = line, by = loose) => matches(own, medians[at]!, at === 0, by);
  const later = medians.map((_, at) => at).slice(index + 1);
  if (fits(index)) {
    // 更像后面的某一笔：多半是笔顺错了，这一笔要判得紧一点
    // 资料里又长又直的笔画只有头尾几个点，先取密一点，免得算远了
    const near = (at: number) => away(line, evenly(medians[at]!, 40));
    const mine = near(index);
    const best = Math.min(mine, ...later.filter((at) => near(at) < mine && fits(at)).map(near));
    if (best === mine || fits(index, line, (loose * 0.6 * (best + mine)) / (2 * mine))) return 'ok';
    return 'early';
  }
  if (fits(index, line.toReversed())) return 'back';
  return later.some((at) => fits(at, line, loose * 0.8)) ? 'early' : 'off';
}
