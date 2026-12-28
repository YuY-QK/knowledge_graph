import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Checkbox, ConfirmButton, Field, Notice, Sheet } from '../../ui/index.ts';
import {
  accessState, disconnectSync, guessDevice, listDevices, login, MIN_PASSWORD, removeDevice, setPassword, type AccessProblem, type AccessState, type Device,
} from '../../usecases/family/access.ts';
import { savedCode, syncNow, syncPossible } from '../../usecases/family/sync.ts';
import type { Dispatch } from '../app/state.ts';
import { describeWhen } from '../common/describe.ts';
import { describeAccess, PasswordField, PasswordForm } from '../common/PasswordForm.tsx';
import { PROBLEMS, useSync } from '../common/useSync.ts';

/** 家长 · 设置里的同步 */
export function SyncSection({ dispatch }: { dispatch: Dispatch }) {
  const { on, by, busy, waiting, at, problem } = useSync();
  const open = (reset = false) => dispatch({ type: 'openOverlay', overlay: { type: 'sync', reset } });
  if (!syncPossible) return <p class="muted">这是预览版，没有服务器，不能同步。要同步，请打开你自己的网址。</p>;
  if (!on) {
    return (
      <div class="stack">
        <p>连上以后，在 iPad 上做的题，电脑上也看得到；换设备不用搬数据；服务器每天自动存一份备份。</p>
        <Button onClick={() => open()}>连上同步</Button>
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
      {(problem === 'denied' || problem === 'password') && <Button onClick={() => open()}>重新连上</Button>}
      {by === 'code' && !problem && (
        <Notice title="设一个家长密码">
          现在用的是同步码：知道它的人都能看到全家的数据，也不能单独取消一台设备。设了家长密码，丢了哪台就取消哪台，忘了 4 位密码也能重设。
          <Button onClick={() => open()}>设家长密码</Button>
        </Notice>
      )}
      <Button variant="soft" disabled={busy} onClick={() => void syncNow()}>
        {busy ? '正在同步……' : '现在同步'}
      </Button>
      {by === 'password' && !problem && <Devices />}
      {by === 'password' && (
        <Button variant="soft" onClick={() => open(true)}>
          换家长密码
        </Button>
      )}
      <ConfirmButton confirm="再点一次，不再同步" onConfirm={() => void disconnectSync()}>
        这台设备不再同步
      </ConfirmButton>
      <p class="muted">不再同步以后，这台设备和服务器上的数据都留着，只是各记各的。</p>
    </div>
  );
}

/** 连着的设备：丢了的可以取消 */
function Devices() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [removed, setRemoved] = useState('');
  const load = () => listDevices().then(setDevices);
  useEffect(() => void load(), []);
  if (!devices) return null;
  return (
    <section class="stack">
      <h4>连着的设备（{devices.length} 台）</h4>
      {removed && <Notice tone="good">取消了“{removed}”。它下次联网打开时，会清掉里面的数据。</Notice>}
      <div>
        {devices.map((device) => (
          <Card key={device.id} title={device.here ? `${device.name}（这一台）` : device.name}>
            <p>上次使用：{describeWhen(device.seenAt, Date.now())}</p>
            {removing === device.id ? (
              <>
                <p>取消以后，它下次联网打开时会清掉里面的全部数据，没传上来的也一起丢掉。想再用，重新输家长密码就行。</p>
                <PasswordForm
                  action={`取消“${device.name}”`}
                  danger
                  onCancel={() => setRemoving(null)}
                  run={async (password) => {
                    const failed = await removeDevice(device.id, password);
                    if (failed) return failed;
                    setRemoved(device.name);
                    setRemoving(null);
                    await load();
                    return null;
                  }}
                />
              </>
            ) : (
              !device.here && (
                <Button variant="soft" aria-label={`取消授权：${device.name}`} onClick={() => setRemoving(device.id)}>
                  丢了或不用了，取消授权
                </Button>
              )
            )}
          </Card>
        ))}
      </div>
    </section>
  );
}

/** 连上同步：家里第一次用就设家长密码，设过的输一次。reset 是换家长密码 */
export function SyncSheet({ kids, reset, onClose }: { kids: number; reset: boolean; onClose: () => void }) {
  const [state, setState] = useState<AccessState | null>(null);
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const [resetting, setResetting] = useState(reset);
  const [done, setDone] = useState(false);
  const [touched, setTouched] = useState(false);
  const load = async () => {
    setProblem(null);
    const result = await accessState();
    if (result.ok) setState(result.value);
    else setProblem(result.problem);
  };
  useEffect(() => void load(), []);

  const making = state !== null && (!state.setUp || resetting);
  /** 要设密码，可是后台的同步码用不了 */
  const blocked = making && state.code !== 'ok' ? state.code : null;
  const title = reset ? '换家长密码' : making ? '设家长密码' : '多设备同步';
  return (
    <Sheet title={title} closeOnBackdrop={!touched} onClose={onClose}>
      {done ? (
        <div class="edit">
          <Notice tone="good" title={reset ? '换好了' : '连上了'}>
            {reset
              ? '已经连着的设备不用重新输。以后连新设备、删除孩子，用新的密码。'
              : kids > 0
                ? '数据已经对好，以后联网时自动同步。别的设备打开同一个网址，输一次家长密码就行。'
                : '以后联网时自动同步。如果服务器上还没有孩子，在这台设备上添加就行，别的设备连上后会看到。'}
          </Notice>
          {making && !reset && <Notice>请把家长密码记在只有你能看到的地方，比如密码管理器。</Notice>}
          <Button onClick={onClose}>好的</Button>
        </div>
      ) : problem || blocked ? (
        <div class="edit">
          <Notice tone="bad">{describeAccess(problem ?? { type: blocked! })}</Notice>
          <Button onClick={() => void load()}>再试一次</Button>
        </div>
      ) : !state ? (
        <p>正在连服务器……</p>
      ) : (
        <AccessForm key={making ? 'make' : 'login'} making={making} reset={resetting} kids={kids} device={state.device?.name} onTouch={() => setTouched(true)} onForgot={() => setResetting(true)} onDone={() => setDone(true)} />
      )}
    </Sheet>
  );
}

interface FormProps {
  /** 设一个新密码，要后台的同步码 */
  making: boolean;
  reset: boolean;
  kids: number;
  /** 服务器记着的这台设备的名字 */
  device: string | undefined;
  onTouch: () => void;
  onForgot: () => void;
  onDone: () => void;
}

function AccessForm({ making, reset, kids, device, onTouch, onForgot, onDone }: FormProps) {
  const { waiting, by } = useSync();
  // 这台设备以前填过同步码，不用再填
  const [known] = useState(savedCode);
  const [code, setCode] = useState('');
  const [password, setValue] = useState('');
  const [again, setAgain] = useState('');
  const [name, setName] = useState(() => device ?? guessDevice());
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const [first] = useState(by === null);
  const askCode = making && (known === null || problem?.type === 'wrong_code');

  const short = making && password !== '' && password.length < MIN_PASSWORD;
  const differs = making && again !== '' && again !== password;
  const ready = password !== '' && (!making || (password.length >= MIN_PASSWORD && again === password && (!askCode || code.trim() !== '')));
  const onPassword = problem && ['wrong_password', 'weak_password'].includes(problem.type) ? describeAccess(problem) : undefined;
  const send = async () => {
    setBusy(true);
    setProblem(null);
    const failed = making ? await setPassword({ code: askCode ? code : known!, password, name }) : await login({ password, name });
    setBusy(false);
    if (failed) setProblem(failed);
    else onDone();
  };
  const typed = (set: (value: string) => void) => (value: string) => {
    onTouch();
    set(value);
  };
  return (
    <form
      class="edit"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !busy) void send();
      }}
    >
      <p>
        {!making
          ? '输一次家长密码，这台设备就连上了。每台设备只输一次。'
          : reset
            ? '要用你在 Cloudflare 后台设的同步码，证明是你本人。已经连着的设备不受影响。'
            : '家长密码用来连新设备、取消丢了的设备、删除孩子。它保护全家的数据，不要用生日、名字，也不要和别的密码一样。'}
      </p>
      {askCode && (
        <Field label="同步码（后台的 SYNC_CODE）" {...(problem?.type === 'wrong_code' && { error: describeAccess(problem) })}>
          {(control) => <input {...control} type={shown ? 'text' : 'password'} autocomplete="off" autocapitalize="off" spellcheck={false} value={code} onInput={(event) => typed(setCode)(event.currentTarget.value)} />}
        </Field>
      )}
      <PasswordField label={making ? `新的家长密码（至少 ${MIN_PASSWORD} 位）` : '家长密码'} fresh={making} value={password} shown={shown} error={onPassword ?? (short && again !== '' ? `至少要 ${MIN_PASSWORD} 位` : undefined)} onInput={typed(setValue)} />
      {making && <PasswordField label="再输一次家长密码" fresh value={again} shown={shown} error={differs && again.length >= password.length ? '两次不一样' : undefined} onInput={typed(setAgain)} />}
      <Checkbox label="显示密码" checked={shown} onChange={setShown} />
      <Field label="给这台设备起个名字">
        {(control) => <input {...control} maxLength={20} value={name} onInput={(event) => typed(setName)(event.currentTarget.value)} />}
      </Field>
      {kids > 0 && first && (
        <Notice>
          这台设备上已经有孩子：会和服务器上的合到一起，一条不少。如果同一个孩子在两台设备上各加过一次，连上后会看到两个，删掉记录少的那个。4 位密码也会变成一样的，以后改的为准。
        </Notice>
      )}
      {problem && !['wrong_code', 'wrong_password', 'weak_password'].includes(problem.type) && <Notice tone="bad">{describeAccess(problem)}</Notice>}
      <Button type="submit" wide disabled={busy || !ready}>
        {busy ? (waiting > 0 ? `正在同步，还有 ${waiting} 项……` : '正在连……') : reset ? '换成新密码' : making ? '设好，连上' : '连上'}
      </Button>
      {!making && (
        <Button variant="text" onClick={onForgot}>
          忘了家长密码
        </Button>
      )}
    </form>
  );
}
