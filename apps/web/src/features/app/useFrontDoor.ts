import { useEffect, useState } from 'preact/hooks';
import { accessState } from '../../usecases/family/access.ts';
import { linkDevice, syncPossible } from '../../usecases/family/sync.ts';
import { useSync } from '../common/useSync.ts';

/** 等服务器多久；没连上网、太慢就先照没有服务器的来 */
const PATIENCE_MS = 2_500;

/** 还没有孩子的设备打开时该看到什么：asking 正在问服务器，locked 要先输家长密码，open 可以直接用 */
export function useFrontDoor(empty: boolean): 'asking' | 'locked' | 'open' {
  const { on } = useSync();
  const [setUp, setSetUp] = useState<boolean | null>(syncPossible ? null : false);
  const ask = empty && !on && setUp === null;
  useEffect(() => {
    if (!ask) return;
    const timer = setTimeout(() => setSetUp((known) => known ?? false), PATIENCE_MS);
    void accessState().then((result) => {
      if (!result.ok) return setSetUp((known) => known ?? false);
      setSetUp(result.value.setUp);
      // 本机的数据被系统清掉过，服务器还认得这台：直接接着用
      if (result.value.device) void linkDevice();
    });
    return () => clearTimeout(timer);
  }, [ask]);
  if (!empty || on) return 'open';
  return setUp === null ? 'asking' : setUp ? 'locked' : 'open';
}
