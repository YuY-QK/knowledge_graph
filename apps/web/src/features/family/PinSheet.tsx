import type { Lock } from '@kg/core';
import { useEffect, useState } from 'preact/hooks';
import { Button, Notice, Sheet } from '../../ui/index.ts';
import { confirmCode } from '../../usecases/family/access.ts';
import { checkPin, pinWait, setPin } from '../../usecases/family/lock.ts';
import { CodeForm } from '../common/CodeForm.tsx';
import { useSync } from '../common/useSync.ts';
import { PinEntry } from './PinEntry.tsx';
import './family.css';

interface Props {
  /** 还没设过密码时是 null */
  lock: Lock | null;
  /** 代替第一句说明 */
  hint?: string;
  onDone: () => void;
  onClose: () => void;
}

/** 家长密码：没设过就设（输两次），设过就输入 */
export function PinSheet({ lock: given, hint, onDone, onClose }: Props) {
  // 打开时定下是设还是输：密码一存好 given 就变了，不能跟着变
  const [lock, setLock] = useState(given);
  /** 忘了密码，正在填同步码 */
  const [forgot, setForgot] = useState(false);
  const { on } = useSync();
  const [length, setLength] = useState(0);
  const [first, setFirst] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [waiting, setWaiting] = useState(0);

  const refreshWait = () => pinWait().then((ms) => setWaiting(Math.ceil(ms / 1000)), () => {});
  useEffect(() => void (lock && refreshWait()), []);
  useEffect(() => {
    if (waiting === 0) return;
    const timer = setTimeout(refreshWait, 1000);
    return () => clearTimeout(timer);
  }, [waiting]);

  const finish = async (pin: string) => {
    try {
      if (lock) {
        const result = await checkPin(pin, lock);
        if (result === 'ok') return onDone();
        setMessage(result === 'wrong' ? '密码不对' : '');
        await refreshWait();
      } else if (first === null) {
        setFirst(pin);
      } else if (first !== pin) {
        setFirst(null);
        setMessage('两次不一样，重新设一个');
      } else {
        await setPin(pin);
        return onDone();
      }
    } catch {
      setMessage('没有存成功，请再试一次');
    }
  };

  if (forgot) {
    return (
      <Sheet key="forgot" title="忘了家长密码" onClose={() => setForgot(false)}>
        <p>填上同步码，就能重新设一个。孩子的记录不受影响，别的设备也跟着换成新的。</p>
        <CodeForm
          action="重新设家长密码"
          run={async (code) => {
            const failed = await confirmCode(code);
            if (failed) return failed;
            setLock(null);
            setWaiting(0);
            setMessage('');
            setForgot(false);
            return null;
          }}
        />
      </Sheet>
    );
  }
  return (
    <Sheet key="pin" title={lock ? '家长密码' : first === null ? '设置家长密码' : '再输一次'} narrow closeOnBackdrop={length === 0 && first === null} onClose={onClose}>
      <p class="pin-hint">
        {lock
          ? (hint ?? '输入 4 位家长密码')
          : first === null
            ? (hint ?? '第一次用，先设一个 4 位的家长密码。别用银行卡之类的重要密码。')
            : '再输一次刚才的 4 位密码'}
      </p>
      <div class="pin-message" aria-live="polite">
        {waiting > 0 ? <Notice tone="bad">错了太多次，请过 {waiting} 秒再试</Notice> : message && <Notice tone="bad">{message}</Notice>}
      </div>
      <PinEntry
        disabled={waiting > 0}
        onFull={finish}
        onChange={(next) => {
          setLength(next);
          if (next === 1) setMessage('');
        }}
      />
      {lock && on && (
        <Button variant="text" wide onClick={() => setForgot(true)}>
          忘了密码
        </Button>
      )}
      {lock && !on && <p class="pin-hint">忘了密码：连上同步的设备才能重新设。</p>}
    </Sheet>
  );
}
