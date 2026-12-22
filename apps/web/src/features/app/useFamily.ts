import { useEffect, useState } from 'preact/hooks';
import { requestPersist } from '../../usecases/check/device.ts';
import { familyState, onFamilyChange, startFamily, type FamilyState } from '../../usecases/family/store.ts';

/** 读全家数据，数据变了重新渲染 */
export function useFamily(): FamilyState {
  const [state, setState] = useState(familyState);
  useEffect(() => {
    const read = () => setState(familyState());
    const stop = onFamilyChange(read);
    void startFamily().then(read);
    // 学习记录只存在这台设备上，请系统别自动清掉
    void requestPersist();
    return stop;
  }, []);
  return state;
}

/** 每分钟、以及从后台切回来时重新渲染，让变暗的状态跟上 */
export function useMinuteTick(): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    const tick = () => setTick((n) => n + 1);
    const visible = () => document.visibilityState === 'visible' && tick();
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);
}
