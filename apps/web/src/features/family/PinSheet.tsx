import type { Lock } from '@kg/core';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Notice, PinPad, Sheet } from '../../ui/index.ts';
import { checkPin, PIN_LENGTH, pinWait, setPin } from '../../usecases/family/lock.ts';
import { confirmPassword } from '../../usecases/family/access.ts';
import { PasswordForm } from '../common/PasswordForm.tsx';
import { useSync } from '../common/useSync.ts';
import './family.css';

interface Props {
  /** 还没设过密码时是 null */
  lock: Lock | null;
  /** 代替第一句说明 */
  hint?: string;
  onDone: () => void;
  onClose: () => void;
}

/** 家长锁：没设过就设（输两次），设过就输入 */
export function PinSheet({ lock: given, hint, onDone, onClose }: Props) {
  // 打开时定下是设还是输：密码一存好 given 就变了，不能跟着变
  const [lock, setLock] = useState(given);
  /** 忘了 4 位密码，正在输家长密码 */
  const [forgot, setForgot] = useState(false);
  const { by } = useSync();
  const [value, setValue] = useState('');
  const [first, setFirst] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [waiting, setWaiting] = useState(0);
  const busy = useRef(false);
  const typed = useRef('');

  const refreshWait = () => pinWait().then((ms) => setWaiting(Math.ceil(ms / 1000)), () => {});
  useEffect(() => void (lock && refreshWait()), []);
  useEffect(() => {
    if (waiting === 0) return;
    const timer = setTimeout(refreshWait, 1000);
    return () => clearTimeout(timer);
  }, [waiting]);

  const show = (next: string) => {
    typed.current = next;
    setValue(next);
  };

  const finish = async (pin: string) => {
    busy.current = true;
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
    busy.current = false;
    show('');
  };

  const digit = (key: string) => {
    if (busy.current || waiting > 0 || typed.current.length >= PIN_LENGTH) return;
    setMessage('');
    show(typed.current + key);
    if (typed.current.length === PIN_LENGTH) void finish(typed.current);
  };
  const remove = () => {
    if (!busy.current) show(typed.current.slice(0, -1));
  };

  // 实体键盘
  const asking = useRef(forgot);
  asking.current = forgot;
  const handlers = useRef({ digit, remove });
  handlers.current = { digit, remove };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      // 正在输家长密码，数字不是给这里的
      if (asking.current || event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^\d$/.test(event.key)) handlers.current.digit(event.key);
      else if (event.key === 'Backspace') handlers.current.remove();
      else return;
      event.preventDefault();
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);

  const title = lock ? '4 位密码' : first === null ? '设 4 位密码' : '再输一次';
  if (forgot) {
    return (
      <Sheet key="forgot" title="忘了 4 位密码" closeOnBackdrop={false} onClose={() => setForgot(false)}>
        <p>输家长密码，就能重新设一个 4 位密码。孩子的记录不受影响。</p>
        <PasswordForm
          action="重设 4 位密码"
          onCancel={() => setForgot(false)}
          run={async (password) => {
            const failed = await confirmPassword(password);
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
    <Sheet key="pin" title={title} narrow closeOnBackdrop={value === '' && first === null} onClose={onClose}>
      <p class="pin-hint">
        {lock
          ? (hint ?? '输入 4 位密码')
          : first === null
            ? (hint ?? '第一次用，先设一个 4 位密码。它只防孩子误点，别用银行卡之类的重要密码。')
            : '再输一次刚才的 4 位密码'}
      </p>
      <div class="pin-message" aria-live="polite">
        {waiting > 0 ? <Notice tone="bad">错了太多次，请过 {waiting} 秒再试</Notice> : message && <Notice tone="bad">{message}</Notice>}
      </div>
      <PinPad filled={value.length} length={PIN_LENGTH} disabled={waiting > 0} onDigit={digit} onDelete={remove} />
      {lock &&
        (by === 'password' ? (
          <Button variant="text" wide onClick={() => setForgot(true)}>
            忘了 4 位密码
          </Button>
        ) : (
          <p class="pin-hint">忘了 4 位密码，要先设过家长密码才能重设。平时在“设置”里可以设。</p>
        ))}
    </Sheet>
  );
}
