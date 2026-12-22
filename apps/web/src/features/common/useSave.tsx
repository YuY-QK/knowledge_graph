import { useRef, useState } from 'preact/hooks';
import { Notice } from '../../ui/index.ts';

/**
 * 页面上的写入操作：做完之前再点不重复做；失败了说出来。
 * run 返回有没有成功。
 */
export function useSave() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await work();
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return { busy, failed, run, error: failed ? <SaveFailed /> : null };
}

export const SaveFailed = () => <Notice tone="bad">没有存成功，请再试一次</Notice>;
