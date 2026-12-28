import type { Family } from '@kg/core';
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, ConfirmButton, Notice, Sheet } from '../../ui/index.ts';
import {
  accessState, connectByCode, connectByPin, disconnectSync, inviteDevice, listDevices, removeDevice, stopInvite, type AccessProblem, type AccessState, type Device,
} from '../../usecases/family/access.ts';
import { syncNow, syncPossible } from '../../usecases/family/sync.ts';
import type { Dispatch } from '../app/state.ts';
import { CodeForm, describeAccess } from '../common/CodeForm.tsx';
import { describeWhen } from '../common/describe.ts';
import { PROBLEMS, useSync } from '../common/useSync.ts';
import { PinEntry } from '../family/PinEntry.tsx';
import { PinSheet } from '../family/PinSheet.tsx';

/** 等新设备连上时，隔多久看一次 */
const LOOK_MS = 3_000;

/** 家长 · 设置里的同步 */
export function SyncSection({ family, dispatch }: { family: Family; dispatch: Dispatch }) {
  const { on, busy, waiting, at, problem } = useSync();
  const open = () => dispatch({ type: 'openOverlay', overlay: { type: 'sync' } });
  if (!syncPossible) return <p class="muted">这是预览版，没有服务器，不能同步。要同步，请打开你自己的网址。</p>;
  if (!on) {
    return (
      <div class="stack">
        <p>连上以后，在 iPad 上做的题，电脑上也看得到；换设备不用搬数据；服务器每天自动存一份备份。</p>
        <Button onClick={open}>连上同步</Button>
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
      {(problem === 'denied' || problem === 'unknown') && <Button onClick={open}>重新连上</Button>}
      <Button variant="soft" disabled={busy} onClick={() => void syncNow()}>
        {busy ? '正在同步……' : '现在同步'}
      </Button>
      {!problem && at !== null && <Devices family={family} />}
      <ConfirmButton confirm="再点一次，不再同步" onConfirm={() => void disconnectSync()}>
        这台设备不再同步
      </ConfirmButton>
      <p class="muted">不再同步以后，这台设备和服务器上的数据都留着，只是各记各的。</p>
    </div>
  );
}

/** 连着的设备：连新的，取消丢了的 */
function Devices({ family }: { family: Family }) {
  const [devices, setDevices] = useState<Device[] | null>(null);
  /** 到什么时候为止可以连新设备 */
  const [until, setUntil] = useState<number | null>(null);
  const [removing, setRemoving] = useState<Device | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const load = async () => {
    const next = await listDevices();
    if (next) setDevices(next);
  };
  useEffect(() => void load(), []);
  useEffect(() => {
    if (until === null) return;
    const timer = setInterval(() => {
      if (Date.now() >= until) setUntil(null);
      else void load();
    }, LOOK_MS);
    return () => clearInterval(timer);
  }, [until]);
  if (!devices) return null;

  const invite = async () => {
    setMessage(null);
    const result = await inviteDevice();
    if (result.ok) setUntil(result.value);
    else setMessage({ tone: 'bad', text: describeAccess(result.problem) });
  };
  const remove = async (device: Device) => {
    setConfirming(false);
    const failed = await removeDevice(device.id);
    setMessage(failed ? { tone: 'bad', text: describeAccess(failed) } : { tone: 'good', text: `取消了“${device.name}”。它下次联网打开时，会清掉里面的数据。` });
    setRemoving(null);
    await load();
  };
  return (
    <section class="stack">
      <h4>连着的设备（{devices.length} 台）</h4>
      {until === null ? (
        <Button variant="soft" onClick={() => void invite()}>
          连新设备
        </Button>
      ) : (
        <Notice title="现在可以连新设备了">
          10 分钟内，在新设备上打开同一个网址，输 4 位家长密码。连上以后会出现在下面。
          <Button
            variant="soft"
            onClick={() => {
              setUntil(null);
              void stopInvite();
            }}
          >
            连好了
          </Button>
        </Notice>
      )}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <div>
        {devices.map((device) => (
          <Card key={device.id} title={device.here ? `${device.name}（这一台）` : device.name}>
            <p>上次使用：{describeWhen(device.seenAt, Date.now())}</p>
            {removing?.id === device.id ? (
              <>
                <p>取消以后，它下次联网打开时会清掉里面的全部数据，没传上来的也一起丢掉。</p>
                <div class="row">
                  <Button variant="danger" onClick={() => setConfirming(true)}>
                    取消“{device.name}”
                  </Button>
                  <Button variant="soft" onClick={() => setRemoving(null)}>
                    算了
                  </Button>
                </div>
              </>
            ) : (
              !device.here && (
                <Button variant="soft" aria-label={`取消授权：${device.name}`} onClick={() => setRemoving(device)}>
                  丢了或不用了，取消授权
                </Button>
              )
            )}
          </Card>
        ))}
      </div>
      {confirming && removing && (
        <PinSheet lock={family.lock} hint={`输入家长密码，取消“${removing.name}”`} onDone={() => void remove(removing)} onClose={() => setConfirming(false)} />
      )}
    </section>
  );
}

/** 连上同步：家里已经在用的，输家长密码；第一台设备，或者手边没有连着的设备，填同步码 */
export function SyncSheet({ kids, onClose }: { kids: number; onClose: () => void }) {
  const [state, setState] = useState<AccessState | null>(null);
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const [useCode, setUseCode] = useState(false);
  const [done, setDone] = useState(false);
  const [first] = useState(!useSync().on);
  const load = async () => {
    setProblem(null);
    const result = await accessState();
    if (result.ok) setState(result.value);
    else setProblem(result.problem);
  };
  useEffect(() => void load(), []);

  const byCode = state !== null && (!state.setUp || useCode);
  const blocked = byCode && state.code !== 'ok' ? state.code : null;
  const finish = (failed: AccessProblem | null) => {
    if (!failed) setDone(true);
    return failed;
  };
  return (
    <Sheet title="多设备同步" closeOnBackdrop={false} narrow={state !== null && !byCode && !done} onClose={onClose}>
      {done ? (
        <div class="edit">
          <Notice tone="good" title="连上了">
            {kids > 0
              ? '以后联网时自动同步。要连别的设备：在这台的“设置”里点“连新设备”，再到那台上输家长密码。'
              : '以后联网时自动同步。如果服务器上还没有孩子，在这台设备上添加就行，别的设备连上后会看到。'}
          </Notice>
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
        <>
          {kids > 0 && first && (
            <Notice>
              这台设备上已经有孩子：会和服务器上的合到一起，一条不少。如果同一个孩子在两台设备上各加过一次，连上后会看到两个，删掉记录少的那个。家长密码也会变成一样的，以后改的为准。
            </Notice>
          )}
          {byCode ? (
            <>
              <p>{state.setUp ? '填上同步码也能连，不用别的设备帮忙。' : '家里的第一台设备要填一次同步码，就是你在 Cloudflare 后台设的那一串。以后连别的设备，输 4 位家长密码就行。'}</p>
              <CodeForm action="连上" run={async (code) => finish(await connectByCode(code))} />
            </>
          ) : (
            <JoinByPin run={async (pin) => finish(await connectByPin(pin))} onCode={() => setUseCode(true)} />
          )}
        </>
      )}
    </Sheet>
  );
}

function JoinByPin({ run, onCode }: { run: (pin: string) => Promise<AccessProblem | null>; onCode: () => void }) {
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  return (
    <>
      <ol class="pin-hint join-steps">
        <li>在一台连着的设备上，打开家长的“设置”，点“连新设备”</li>
        <li>在这里输 4 位家长密码</li>
      </ol>
      <div class="pin-message" aria-live="polite">
        {problem && <Notice tone="bad">{describeAccess(problem)}</Notice>}
      </div>
      <PinEntry
        disabled={false}
        onFull={async (pin) => {
          setProblem(await run(pin));
        }}
        onChange={(length) => length === 1 && setProblem(null)}
      />
      <Button variant="text" wide onClick={onCode}>
        手边没有连着的设备
      </Button>
    </>
  );
}
