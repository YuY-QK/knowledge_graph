import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inkLength, inkPoint, judgeStroke, type InkPoint, type StrokeData } from '../src/index.ts';

const HANZI = JSON.parse(readFileSync(new URL('../../content/chinese/hanzi.json', import.meta.url), 'utf8')) as Record<string, StrokeData>;
const strokes = Object.entries(HANZI).flatMap(([char, data]) => data.medians.map((line, at) => ({ char, data, line, at })));

/** 固定种子，-0.5 到 0.5 */
let seed = 11;
const jitter = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
/** 像手写的一笔：多取些点，整笔挪一点、抖一点 */
const hand = (line: readonly InkPoint[], shake: number): InkPoint[] => {
  const [dx, dy] = [jitter() * 80, jitter() * 80];
  return line.flatMap((to, i) => {
    const from = line[i - 1] ?? to;
    return [0.25, 0.5, 0.75, 1].map((share): InkPoint => [from[0] + (to[0] - from[0]) * share + dx + jitter() * shake, from[1] + (to[1] - from[1]) * share + dy + jitter() * shake]);
  });
};
const share = (all: readonly boolean[]) => all.filter(Boolean).length / all.length;

describe('手写的一笔', () => {
  it('照着标准写，每一笔都对', () => {
    expect(strokes.filter(({ data, line, at }) => judgeStroke(line, data, at) !== 'ok').map(({ char, at }) => `${char}${at}`)).toEqual([]);
  });
  it('写歪一点、手抖一点，基本都算对', () => {
    const verdicts = Array.from({ length: 5 }, () => strokes.map(({ data, line, at }) => judgeStroke(hand(line, 30), data, at) === 'ok')).flat();
    expect(share(verdicts)).toBeGreaterThan(0.97);
  });
  it('反着写，都不算对，长一点的说得出是方向反了', () => {
    const back = strokes.map(({ data, line, at }) => ({ long: inkLength(line) > 200, verdict: judgeStroke([...line].reverse(), data, at) }));
    expect(back.filter(({ verdict }) => verdict === 'ok')).toEqual([]);
    expect(share(back.filter(({ long }) => long).map(({ verdict }) => verdict === 'back'))).toBeGreaterThan(0.9);
  });
  it('跳过一笔先写后面的，基本都发现得了', () => {
    const skipped = strokes.filter(({ data, at }) => at + 1 < data.medians.length).map(({ data, at }) => judgeStroke(data.medians[at + 1]!, data, at));
    expect(share(skipped.map((verdict) => verdict !== 'ok'))).toBeGreaterThan(0.95);
    expect(skipped).toContain('early');
  });
  it('点一下、写在别处，都不算对', () => {
    const { data } = strokes[0]!;
    expect(judgeStroke([[300, 300]], data, 0)).toBe('off');
    expect(judgeStroke([[900, -80], [980, -80]], data, 0)).not.toBe('ok');
  });
  it('格子里的位置换成笔画资料的坐标', () => {
    expect([inkPoint(0, 0, 320), inkPoint(160, 160, 320), inkPoint(320, 320, 320)]).toEqual([[0, 900], [512, 388], [1024, -124]]);
  });
});
