import { Button, Notice } from '../../ui/index.ts';
import { acceptUpdate } from '../../usecases/shell/updates.ts';
import { useShell } from '../shell/useShell.ts';

interface Props {
  /** 弹层开着时不提示更新，免得打断 */
  busy: boolean;
  /** 读不出来的记录数 */
  unreadable: number;
  /** 没能记住上次选的孩子 */
  notRemembered?: boolean;
}

export function Banners({ busy, unreadable, notRemembered = false }: Props) {
  const { updateAvailable } = useShell();
  return (
    <div class="banners">
      {unreadable > 0 && <Notice tone="bad">有 {unreadable} 条记录读不出来</Notice>}
      {notRemembered && <Notice tone="bad">没有存成功：下次打开可能不是这个孩子</Notice>}
      {updateAvailable && !busy && (
        <Notice title="有新版本">
          <Button onClick={acceptUpdate}>现在更新</Button>
        </Notice>
      )}
    </div>
  );
}
