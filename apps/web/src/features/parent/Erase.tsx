import type { Family, Kid } from '@kg/core';
import { useState } from 'preact/hooks';
import { Button, Notice, Sheet } from '../../ui/index.ts';
import { confirmPassword } from '../../usecases/family/access.ts';
import { countRecords, removeEverything, removeKid } from '../../usecases/family/backup.ts';
import { PasswordForm } from '../common/PasswordForm.tsx';
import { useSync } from '../common/useSync.ts';
import { useSave } from '../common/useSave.tsx';
import { PinSheet } from '../family/PinSheet.tsx';
import { BackupButton } from './Backup.tsx';

interface Props {
  family: Family;
  /** 不传是清空全部 */
  kid: Kid | undefined;
  onClose: () => void;
}

/** 删除孩子或清空：列出要删什么 → 先备份 → 输密码 → 删除。设了家长密码的输家长密码，要联网；没有的输 4 位密码 */
export function EraseSheet({ family, kid: given, onClose }: Props) {
  // 删掉以后家里就没有这个孩子了，最后一步还要说名字
  const [kid] = useState(given);
  const [counts] = useState(() => countRecords(given?.id));
  const [step, setStep] = useState<'list' | 'pin' | 'done'>('list');
  const save = useSave();
  const { on, by } = useSync();
  const what = kid ? `删除${kid.name}` : '清空全部数据';
  const erase = async () => {
    setStep((await save.run(() => (kid ? removeKid(kid.id) : removeEverything()))) ? 'done' : 'list');
  };

  if (step === 'pin' && by === 'password') {
    return (
      <Sheet key="password" title={what} closeOnBackdrop={false} onClose={() => setStep('list')}>
        <p>最后一步，输家长密码。删了以后，服务器、连着的设备和服务器上的自动备份里都没有了。</p>
        <PasswordForm
          action={what}
          danger
          onCancel={() => setStep('list')}
          run={async (password) => {
            const failed = await confirmPassword(password);
            if (!failed) await erase();
            return failed;
          }}
        />
      </Sheet>
    );
  }
  if (step === 'pin') {
    return <PinSheet key="pin" lock={family.lock} hint={`输入 4 位密码，${what}`} onDone={() => void erase()} onClose={() => setStep('list')} />;
  }
  return (
    <Sheet key={step} title={what} onClose={onClose}>
      {step === 'done' ? (
        <div class="edit">
          <Notice tone="good" title={kid ? `${kid.name}和全部记录已经从这台设备删掉了` : '已经清空'}>
            以前下载的备份文件里还有这些内容，不想留的话要自己删。
            {on ? '服务器和它的自动备份里也会删掉；连了同步的设备，下次联网打开时删掉。' : '别的设备上如果也有，要在那台设备上再删一次。'}
          </Notice>
          <Button onClick={onClose}>好的</Button>
        </div>
      ) : (
        <div class="edit">
          <p>会删掉这些，删了就找不回来，除非有备份：</p>
          <ul class="counts">
            {!kid && <li>{family.kids.length} 个孩子</li>}
            <li>{counts.events} 条学习记录</li>
            <li>{counts.mistakes} 道错题</li>
            <li>{counts.explanations} 次讲解</li>
            <li>{counts.tasks} 个任务</li>
            {!kid && <li>自己加的和改过的知识点、题目、连线、补充，以及学习规则</li>}
          </ul>
          {!kid && <p class="muted">4 位密码和这台设备的设置会留着。</p>}
          <p>删除前先下载一份备份：</p>
          <BackupButton />
          {save.error}
          <div class="row erase-row">
            <Button variant="danger" disabled={save.busy} onClick={() => setStep('pin')}>
              {what}
            </Button>
            <Button variant="soft" onClick={onClose}>
              算了
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
