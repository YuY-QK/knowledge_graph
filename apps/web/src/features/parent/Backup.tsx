import type { Family } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Checkbox, Notice, Sheet } from '../../ui/index.ts';
import { BadBackup, compareBackup, readBackup, restoreBackup, saveBackup, type Backup } from '../../usecases/family/backup.ts';
import type { Dispatch } from '../app/state.ts';
import { describeWhen } from '../common/describe.ts';
import { FileButton } from '../common/FileButton.tsx';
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
  const { on } = useSync();
  return (
    <>
      <Notice tone={backupDue(since) ? 'bad' : 'normal'}>
        {on ? '数据在这台设备和你的服务器上各有一份，但误删会同步到所有设备，还是要有备份。' : '数据只存在这台设备上，设备丢了或清掉网站数据就没有了。'}
        {at ? `上次备份：${describeWhen(at, Date.now())}。` : '还没有下载过备份。'}建议每个月下载一次，存到网盘或电脑上。
      </Notice>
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

type Step = { type: 'pick'; problem?: string } | { type: 'preview'; backup: Backup; changed: number; deleted: number } | { type: 'done' };

/** 从备份恢复：和现在的数据合并，不会冲掉后来的改动 */
export function RestoreSheet({ needsPin, onPin, onClose }: { /** 新设备上还没有 4 位密码：备份里不带，恢复完先设一个 */ needsPin: boolean; onPin: () => void; onClose: () => void }) {
  const [step, setStep] = useState<Step>({ type: 'pick' });
  const [revive, setRevive] = useState(false);
  const save = useSave();
  const read = async (file: File) => {
    try {
      const backup = await readBackup(await file.text());
      setStep({ type: 'preview', backup, ...compareBackup(backup) });
    } catch (error) {
      setStep({ type: 'pick', problem: error instanceof BadBackup ? error.message : '这个文件读不出来，换一个试试' });
    }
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
