import { useEffect, useState } from 'preact/hooks';
import { Notice } from '../../ui/index.ts';
import { loadFigure, readyFigure } from '../../usecases/content/figures.ts';

/**
 * 自带题的题图。内容随应用一起发布，发布前逐张查过只有画图用的标签，所以能直接放进页面。
 * label 是读屏时说的；题目里已经写清楚的，说“题图”就够
 */
export function Drawing({ id, label = '题图' }: { id: string; label?: string }) {
  const [svg, setSvg] = useState(readyFigure(id));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let left = false;
    setFailed(false);
    setSvg(readyFigure(id));
    loadFigure(id).then((loaded) => left || setSvg(loaded), () => left || setFailed(true));
    return () => {
      left = true;
    };
  }, [id]);
  if (failed) return <Notice tone="bad">题图没有打开，把应用关掉再打开一次</Notice>;
  return <span class="drawing" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg ?? '' }} />;
}

/** 选项是图时交给 Choices 画 */
export const drawOption = (id: string, index: number) => <Drawing id={id} label={`第 ${index + 1} 个图`} />;
