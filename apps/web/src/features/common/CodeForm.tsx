import { useState } from 'preact/hooks';
import { Button, Checkbox, Field } from '../../ui/index.ts';
import type { AccessProblem } from '../../usecases/family/access.ts';

/** 没办成的原因，怎么办 */
export function describeAccess(problem: AccessProblem): string {
  switch (problem.type) {
    case 'locked':
      return `错太多次了，请过 ${Math.ceil(problem.wait / 60_000)} 分钟再试。`;
    case 'offline':
      return '连不上服务器。这一步要联网，请连上网再试。';
    case 'busy':
      return '服务器暂时没处理好，请过一会儿再试。';
    case 'off':
      return '服务器还没有开通同步：在 Cloudflare 后台加上 SYNC_CODE 密钥。';
    case 'weak_code':
      return '服务器上的同步码太短，至少要 12 位，请在后台换一个长的。';
    case 'wrong_code':
      return '同步码不对。';
    case 'wrong_pin':
      return `密码不对，还能试 ${problem.left} 次。`;
    case 'closed':
      return '现在还不能连：先在连着的设备上点“连新设备”，10 分钟内在这里输密码。';
    case 'not_connected':
      return '服务器不认得这台设备了，请到“设置”里重新连上同步。';
    case 'not_found':
      return '服务器上没有这份备份了，换一份试试。';
  }
}

interface Props {
  action: string;
  /** 返回没办成的原因；办成了返回 null，由调用的地方换画面 */
  run: (code: string) => Promise<AccessProblem | null>;
}

/** 填后台的同步码：连第一台设备、忘了家长密码时才用 */
export function CodeForm({ action, run }: Props) {
  const [code, setCode] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const send = async () => {
    setBusy(true);
    setProblem(null);
    const failed = await run(code);
    if (!failed) return;
    setProblem(failed);
    setBusy(false);
  };
  return (
    <form
      class="edit"
      onSubmit={(event) => {
        event.preventDefault();
        if (code.trim() && !busy) void send();
      }}
    >
      <Field label="同步码（Cloudflare 后台的 SYNC_CODE）" {...(problem && { error: describeAccess(problem) })}>
        {(control) => (
          <input
            {...control}
            type={shown ? 'text' : 'password'}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            value={code}
            onInput={(event) => setCode(event.currentTarget.value)}
          />
        )}
      </Field>
      <Checkbox label="显示出来" checked={shown} onChange={setShown} />
      <Button type="submit" wide disabled={busy || !code.trim()}>
        {busy ? '请稍等……' : action}
      </Button>
    </form>
  );
}
