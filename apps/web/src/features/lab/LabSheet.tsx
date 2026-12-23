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
          连上网，把应用关掉再打开一次。
        </Notice>
      )}
      {!failed && page === null && <Notice>正在打开……</Notice>}
      {page !== null && <iframe class="lab" title={lab.title} sandbox="allow-scripts" srcdoc={page} />}
    </Sheet>
  );
}
