import type { Random } from '@kg/core';

/** [a, b] 之间的整数，两头都取得到 */
export const int = (random: Random, a: number, b: number): number => a + Math.floor(random() * (b - a + 1));

export const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)]!;

export function shuffle<T>(random: Random, list: readonly T[]): T[] {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
