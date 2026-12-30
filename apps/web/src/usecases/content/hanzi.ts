import type { StrokeData } from '@kg/core';

// 要会写的字的笔画。文件会越来越大，用到时才读；读过一次就留着
let hanzi: Record<string, StrokeData> | null = null;

/** 已经读好的，没有就是 undefined */
export const readyHanzi = (char: string): StrokeData | undefined => hanzi?.[char];

export async function loadHanzi(char: string): Promise<StrokeData> {
  hanzi ??= (await import('@kg/content/chinese/hanzi.json')).default as unknown as Record<string, StrokeData>;
  const data = hanzi[char];
  if (!data) throw new Error(`没有“${char}”的笔画`);
  return data;
}
