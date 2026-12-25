import { same } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Notice } from '../../ui/index.ts';

// 没存的内容留在内存里：编辑到一半被自动锁上，再打开还能接着写
const drafts = new Map<string, unknown>();

/** key 是在编辑哪一样东西；换一个 key 时组件要重新创建 */
export function useDraft<T>(key: string, initial: () => T) {
  const [start] = useState(initial);
  const [restored] = useState(drafts.has(key));
  const [value, setValue] = useState<T>(() => (drafts.has(key) ? (drafts.get(key) as T) : start));
  const set = (next: T) => {
    setValue(next);
    if (same(next, start)) drafts.delete(key);
    else drafts.set(key, next);
  };
  return {
    value,
    set,
    /** 是上次没存的 */
    restored,
    dirty: !same(value, start),
    /** 存好了或者不要了 */
    forget: () => void drafts.delete(key),
  };
}

/** 有没存的内容时，离开前问一次 */
export function useLeave(dirty: boolean, leave: () => void) {
  const [asking, setAsking] = useState(false);
  return {
    request: () => (dirty ? setAsking(true) : leave()),
    question:
      asking && dirty ? (
        <Notice tone="bad" title="刚写的还没存">
          <div class="row">
            <Button variant="danger" onClick={leave}>
              不要了
            </Button>
            <Button variant="soft" onClick={() => setAsking(false)}>
              接着写
            </Button>
          </div>
        </Notice>
      ) : null,
  };
}

export const Restored = () => <Notice>上次没存的内容还在，可以接着写。</Notice>;
