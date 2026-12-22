import { useEffect, useRef } from 'preact/hooks';
import { AUTO_LOCK_MS } from '../../usecases/family/lock.ts';

/** active 期间，太久没操作就调用 lock；从后台回来时也判断 */
export function useAutoLock(active: boolean, lock: () => void): void {
  const latest = useRef(lock);
  latest.current = lock;

  useEffect(() => {
    if (!active) return;
    let last = Date.now();
    const expired = () => {
      if (Date.now() - last < AUTO_LOCK_MS) return false;
      latest.current();
      return true;
    };
    // 先判断再记时间：放了很久以后的第一下点按，应该锁上而不是续上
    const touch = () => void (expired() || (last = Date.now()));
    const timer = setInterval(expired, 1000);
    addEventListener('pointerdown', touch, true);
    addEventListener('keydown', touch, true);
    document.addEventListener('visibilitychange', expired);
    return () => {
      clearInterval(timer);
      removeEventListener('pointerdown', touch, true);
      removeEventListener('keydown', touch, true);
      document.removeEventListener('visibilitychange', expired);
    };
  }, [active]);
}
