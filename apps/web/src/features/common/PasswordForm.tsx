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
    case 'wrong_password':
      return '家长密码不对。';
    case 'weak_password':
      return '家长密码至少要 10 位。';
    case 'need_password':
      return '服务器不认得这台设备了，请到“设置”里重新连上同步。';
    case 'not_found':
      return '服务器上没有这份备份了，换一份试试。';
  }
}

interface InputProps {
  label: string;
  value: string;
  shown: boolean;
  fresh?: boolean;
  error?: string | undefined;
  onInput: (value: string) => void;
}

/** 家长密码的输入框。fresh 是设新的 */
export const PasswordField = ({ label, value, shown, fresh = false, error, onInput }: InputProps) => (
  <Field label={label} {...(error && { error })}>
    {(control) => (
      <input
        {...control}
        type={shown ? 'text' : 'password'}
        autocomplete={fresh ? 'new-password' : 'current-password'}
        autocapitalize="off"
        spellcheck={false}
        value={value}
        onInput={(event) => onInput(event.currentTarget.value)}
      />
    )}
  </Field>
);

interface Props {
  /** 按钮上写做什么 */
  action: string;
  danger?: boolean;
  /** 返回没办成的原因；办成了返回 null，由调用的地方换画面 */
  run: (password: string) => Promise<AccessProblem | null>;
  onCancel: () => void;
}

/** 再输一次家长密码 */
export function PasswordForm({ action, danger = false, run, onCancel }: Props) {
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const send = async () => {
    setBusy(true);
    setProblem(null);
    const failed = await run(password);
    if (!failed) return;
    setProblem(failed);
    setBusy(false);
  };
  return (
    <form
      class="edit"
      onSubmit={(event) => {
        event.preventDefault();
        if (password && !busy) void send();
      }}
    >
      <PasswordField label="家长密码（10 位以上的那个）" value={password} shown={shown} error={problem ? describeAccess(problem) : undefined} onInput={setPassword} />
      <Checkbox label="显示密码" checked={shown} onChange={setShown} />
      <div class="row">
        <Button type="submit" {...(danger && { variant: 'danger' as const })} disabled={busy || !password}>
          {busy ? '请稍等……' : action}
        </Button>
        <Button variant="soft" disabled={busy} onClick={onCancel}>
          算了
        </Button>
      </div>
    </form>
  );
}
