// 自带题的题图。文件比较大，用到时才读；读过一次就留着，下一张马上能显示
type Figures = Record<string, string>;

let figures: Figures | null = null;

/** 已经读好的，没有就是 undefined */
export const readyFigure = (id: string): string | undefined => figures?.[id];

export async function loadFigure(id: string): Promise<string> {
  figures ??= (await import('@kg/content/figures.json')).default as Figures;
  const figure = figures[id];
  if (figure === undefined) throw new Error(`没有题图 ${id}`);
  return figure;
}
