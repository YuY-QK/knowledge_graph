import type { StrokeData } from '@kg/core';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Notice } from '../../ui/index.ts';
import { loadHanzi, readyHanzi } from '../../usecases/content/hanzi.ts';

/** 读好这个字的笔画再画里面的 */
export function Hanzi({ char, children }: { char: string; children: (data: StrokeData) => ComponentChildren }) {
  const [data, setData] = useState(readyHanzi(char));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let left = false;
    setFailed(false);
    setData(readyHanzi(char));
    loadHanzi(char).then((loaded) => left || setData(loaded), () => left || setFailed(true));
    return () => {
      left = true;
    };
  }, [char]);
  if (failed) return <Notice tone="bad">这个字的笔画没有打开，把应用关掉再打开一次</Notice>;
  return <>{data ? children(data) : <div class="handwrite" />}</>;
}
