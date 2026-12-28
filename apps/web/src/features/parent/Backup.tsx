import { BadBackup, type Backup, type Family } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Checkbox, Notice, Sheet } from '../../ui/index.ts';
import { fetchBackup, listBackups } from '../../usecases/family/access.ts';
import { compareBackup, readBackup, restoreBackup, saveBackup } from '../../usecases/family/backup.ts';
import type { Dispatch } from '../app/state.ts';
import { describeWhen } from '../common/describe.ts';
import { FileButton } from '../common/FileButton.tsx';
import { describeAccess, PasswordForm } from '../common/PasswordForm.tsx';
import { changeSettings, settings } from '../common/settings.ts';
import { useSync } from '../common/useSync.ts';
import { useSave } from '../common/useSave.tsx';

const DAY = 86_400_000;

/** 该下载备份了：超过 30 天没下载，或者用了 3 天还没下载过。since 是最早的学习记录 */
export function backupDue(since: number | undefined): boolean {
  const { backupAt } = settings();
  if (backupAt) return Date.now() - backupAt > 30 * DAY;
  return since !== undefined && Date.now() - since > 3 * DAY;
}

/** 最早的学习记录；还没有就是 undefined */
export const firstUse = (family: Family): number | undefined =>
  family.events.length ? family.events.reduce((first, { at }) => Math.min(first, at), Infinity) : undefined;

/** 下载备份，并记下时间 */
export function BackupButton({ onSaved }: { onSaved?: () => void }) {
  const save = useSave();
  const [done, setDone] = useState(false);
  const run = () =>
    save.run(async () => {
      if ((await saveBackup()) === 'cancelled') return;
      await changeSettings({ backupAt: Date.now() });
      setDone(true);
      onSaved?.();
    });
  return (
    <>
      <Button disabled={save.busy} onClick={() => void run()}>
        下载备份
      </Button>
      {done && <Notice tone="good">备份文件已经交给系统保存。请确认它真的在“文件”、网盘或电脑里。</Notice>}
      {save.error}
    </>
  );
}

export function BackupSection({ since, dispatch }: { since: number | undefined; dispatch: Dispatch }) {
  const [at, setAt] = useState(settings().backupAt);
  const { on, by, backupAt } = useSync();
  // 每天第一次同步时存；同步正常、却好几天没存成，才算有问题
  const stale = on && backupAt !== null && Date.now() - backupAt > 3 * DAY;
  return (
    <>
      <Notice tone={backupDue(since) ? 'bad' : 'normal'}>
        {on ? '数据在这台设备和你的服务器上各有一份，但误删会同步到所有设备，还是要有备份。' : '数据只存在这台设备上，设备丢了或清掉网站数据就没有了。'}
        {at ? `上次备份：${describeWhen(at, Date.now())}。` : '还没有下载过备份。'}建议每个月下载一次，存到网盘或电脑上。
      </Notice>
      {on && (
        <Notice tone={stale ? 'bad' : 'normal'}>
          {backupAt === null ? '服务器还没有自动备份过，同步以后过一会儿就会存第一份。' : `服务器上次自动备份：${describeWhen(backupAt, Date.now())}。`}
          {stale && '超过 3 天没有存成了，请先手动下载一份。'}
          每天第一次同步时自动存一份，留最近 7 天和最近 4 周的。{by === 'code' && '设了家长密码，才能从里面恢复。'}
        </Notice>
      )}
      <div class="stack">
        <BackupButton onSaved={() => setAt(settings().backupAt)} />
        <Button variant="soft" onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'restore' } })}>
          从备份恢复
        </Button>
      </div>
      <p class="muted">备份里有孩子的昵称和学习记录，没有加密，要自己收好。在另一台设备上“从备份恢复”，可以把两边的记录合到一起。</p>
    </>
  );
}

type Step = { type: 'pick'; problem?: string } | { type: 'server'; names: string[] } | { type: 'password'; name: string; names: string[] } | { type: 'preview'; backup: Backup; changed: number; deleted: number } | { type: 'done' };

/** 2026-12-28.txt → 12 月 28 日 */
const describeDay = (name: string): string => `${Number(name.slice(5, 7))} 月 ${Number(name.slice(8, 10))} 日`;

/** 从备份恢复：和现在的数据合并，不会冲掉后来的改动 */
export function RestoreSheet({ needsPin, onPin, onClose }: { /** 新设备上还没有 4 位密码：备份里不带，恢复完先设一个 */ needsPin: boolean; onPin: () => void; onClose: () => void }) {
  const [step, setStep] = useState<Step>({ type: 'pick' });
  const [revive, setRevive] = useState(false);
  const save = useSave();
  const { by } = useSync();
  const [asking, setAsking] = useState(false);
  const open = async (text: () => Promise<string>) => {
    try {
      const backup = await readBackup(await text());
      setStep({ type: 'preview', backup, ...compareBackup(backup) });
    } catch (error) {
      setStep({ type: 'pick', problem: error instanceof BadBackup ? error.message : '这个文件读不出来，换一个试试' });
    }
  };
  const read = (file: File) => open(() => file.text());
  const askServer = async () => {
    setAsking(true);
    const result = await listBackups();
    setAsking(false);
    if (!result.ok) setStep({ type: 'pick', problem: describeAccess(result.problem) });
    else if (result.value.length === 0) setStep({ type: 'pick', problem: '服务器上还没有自动备份，过一会儿再来看。' });
    else setStep({ type: 'server', names: result.value });
  };
  const pick = (label: string, variant: 'primary' | 'soft') => <FileButton label={label} variant={variant} disabled={save.busy} accept=".txt,text/plain" onPick={(file) => void read(file)} />;
  return (
    <Sheet title="从备份恢复" onClose={onClose}>
      <div class="edit">
        {step.type === 'pick' && (
          <>
            {step.problem && <Notice tone="bad">{step.problem}</Notice>}
            <p>选以前下载的备份文件（.txt）。备份会和现在的数据合到一起：同一处两边都改过的，以后改的为准。</p>
            {pick('选备份文件', 'primary')}
            {by === 'password' && (
              <Button variant="soft" disabled={asking} onClick={() => void askServer()}>
                {asking ? '正在找……' : '用服务器上自动存的'}
              </Button>
            )}
          </>
        )}
        {step.type === 'server' && (
          <>
            <p>选哪一天的？存的是那天第一次同步之前的样子。</p>
            <div class="stack">
              {step.names.map((name) => (
                <Button key={name} variant="soft" onClick={() => setStep({ type: 'password', name, names: step.names })}>
                  {describeDay(name)}
                </Button>
              ))}
            </div>
          </>
        )}
        {step.type === 'password' && (
          <>
            <p>要打开 {describeDay(step.name)}的备份，请输家长密码。</p>
            <PasswordForm
              action="打开这份备份"
              onCancel={() => setStep({ type: 'server', names: step.names })}
              run={async (password) => {
                const result = await fetchBackup(step.name, password);
                if (!result.ok) return result.problem;
                await open(async () => result.value);
                return null;
              }}
            />
          </>
        )}
        {step.type === 'preview' && (
          <>
            <p>
              {describeWhen(step.backup.at, Date.now())}的备份，有 {step.backup.records.length} 条记录，
              {step.changed > 0 ? `其中 ${step.changed} 条会加进来或更新。` : '这台设备上都已经有了。'}
            </p>
            {step.deleted > 0 && (
              <Checkbox label={`有 ${step.deleted} 条是后来在这台设备上删掉的，也找回来`} checked={revive} onChange={setRevive} />
            )}
            {save.error}
            <div class="row">
              <Button
                disabled={save.busy || (step.changed === 0 && !revive)}
                onClick={() => void save.run(() => restoreBackup(step.backup, revive)).then((ok) => ok && setStep({ type: 'done' }))}
              >
                恢复
              </Button>
              {pick('换一个文件', 'soft')}
            </div>
          </>
        )}
        {step.type === 'done' && (
          <>
            <Notice tone="good" title="恢复好了">{needsPin && '备份里不带 4 位密码，请给这台设备设一个。'}</Notice>
            {needsPin ? <Button onClick={onPin}>设 4 位密码</Button> : <Button onClick={onClose}>去看看</Button>}
          </>
        )}
      </div>
    </Sheet>
  );
}
