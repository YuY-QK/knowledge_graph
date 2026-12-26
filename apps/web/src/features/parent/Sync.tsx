import { useState } from 'preact/hooks';
import { Button, ConfirmButton, Field, Notice, Sheet } from '../../ui/index.ts';
import { connectSync, disconnectSync, syncNow, syncPossible, type SyncProblem } from '../../usecases/family/sync.ts';
import type { Dispatch } from '../app/state.ts';
import { describeWhen } from '../common/describe.ts';
import { PROBLEMS, useSync } from '../common/useSync.ts';

/** 家长 · 设置里的同步 */
export function SyncSection({ dispatch }: { dispatch: Dispatch }) {
  const { on, busy, waiting, at, problem } = useSync();
  if (!syncPossible) return <p class="muted">这是预览版，没有服务器，不能同步。要同步，请打开你自己的网址。</p>;
  if (!on) {
    return (
      <div class="stack">
        <p>连上以后，在 iPad 上做的题，电脑上也看得到；换设备不用搬数据。</p>
        <Button onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'sync' } })}>连上同步</Button>
      </div>
    );
  }
  return (
    <div class="stack">
      <Notice tone={problem ? 'bad' : waiting > 0 ? 'normal' : 'good'}>
        {problem ? PROBLEMS[problem] : waiting > 0 ? '正在传。' : '都传好了。'}
        {waiting > 0 && `还有 ${waiting} 项没传完。`}
        {at !== null && `上次同步：${describeWhen(at, Date.now())}。`}
      </Notice>
      <Button variant="soft" disabled={busy} onClick={() => void syncNow()}>
        {busy ? '正在同步……' : '现在同步'}
      </Button>
      {problem === 'denied' && <Button onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'sync' } })}>重新填同步码</Button>}
      <ConfirmButton confirm="再点一次，不再同步" onConfirm={() => void disconnectSync()}>
        这台设备不再同步
      </ConfirmButton>
      <p class="muted">不再同步以后，这台设备和服务器上的数据都留着，只是各记各的。</p>
    </div>
  );
}

/** 填同步码 */
export function SyncSheet({ kids, onClose }: { kids: number; onClose: () => void }) {
  const { waiting } = useSync();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<SyncProblem | null>(null);
  const connect = async () => {
    setBusy(true);
    setProblem(null);
    const failed = await connectSync(code);
    setBusy(false);
    setProblem(failed);
    setDone(failed === null);
  };
  return (
    <Sheet title="多设备同步" closeOnBackdrop={!busy && !code} onClose={onClose}>
      {done ? (
        <div class="edit">
          <Notice tone="good" title="连上了">
            {kids > 0 ? '数据已经对好，以后联网时自动同步。每台设备都要连一次。' : '服务器上还没有孩子。在这台设备上添加就行，别的设备连上后会看到。'}
          </Notice>
          <Button onClick={onClose}>好的</Button>
        </div>
      ) : (
        <form
          class="edit"
          onSubmit={(event) => {
            event.preventDefault();
            if (code.trim() && !busy) void connect();
          }}
        >
          <p>填你在 Cloudflare 后台设的同步码（SYNC_CODE）。每台设备只填一次。</p>
          <Field label="同步码" {...(problem && { error: PROBLEMS[problem] })}>
            {(control) => (
              <input {...control} type="password" autocomplete="off" autocapitalize="off" spellcheck={false} value={code} onInput={(event) => setCode(event.currentTarget.value)} />
            )}
          </Field>
          {kids > 0 && (
            <Notice>
              这台设备上已经有孩子：会和服务器上的合到一起，一条不少。如果同一个孩子在两台设备上各加过一次，连上后会看到两个，删掉记录少的那个。4 位密码也会变成一样的，以后改的为准。
            </Notice>
          )}
          <Button type="submit" wide disabled={busy || !code.trim()}>
            {busy ? (waiting > 0 ? `正在同步，还有 ${waiting} 项……` : '正在连……') : '连上'}
          </Button>
        </form>
      )}
    </Sheet>
  );
}
