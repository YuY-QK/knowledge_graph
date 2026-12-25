import { useEffect, useState } from 'preact/hooks';
import { Notice, Sheet } from '../../ui/index.ts';
import { openLab, type Lab } from '../../usecases/content/labs.ts';
import './lab.css';

/** 整屏打开一个互动页面。页面是第三方做的，关在隔离的框里，碰不到应用的数据 */
export function LabSheet({ lab, onClose }: { lab: Lab; onClose: () => void }) {
  const [page, setPage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    openLab(lab.id).then(setPage, () => setFailed(true));
  }, []);

  return (
    <Sheet title={lab.title} full closeOnBackdrop={false} onClose={onClose}>
      {failed && (
        <Notice tone="bad" title="没有打开">
          {lab.phet ? '这个实验还没存到这台设备上，第一次要连网下载。连上网再打开一次。' : '连上网，把应用关掉再打开一次。'}
        </Notice>
      )}
      {!failed && page === null && <Notice>{lab.phet ? '正在打开。第一次打开要下载几 MB，稍等一会儿……' : '正在打开……'}</Notice>}
      {page !== null && <iframe class="lab" title={lab.title} sandbox="allow-scripts" srcdoc={page} />}
      {lab.phet && <p class="lab-credit">仿真实验：PhET Interactive Simulations，科罗拉多大学博尔德分校，CC BY-NC 4.0（phet.colorado.edu）</p>}
    </Sheet>
  );
}
