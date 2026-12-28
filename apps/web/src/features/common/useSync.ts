import { useEffect, useState } from 'preact/hooks';
import { onSyncChange, syncState, type SyncProblem, type SyncState } from '../../usecases/family/sync.ts';

/** 同步的情况，变了重新渲染 */
export function useSync(): SyncState {
  const [state, setState] = useState(syncState);
  useEffect(() => {
    const read = () => setState(syncState());
    read();
    return onSyncChange(read);
  }, []);
  return state;
}

/** 为什么没同步成，怎么办 */
export const PROBLEMS: Record<SyncProblem, string> = {
  offline: '连不上服务器。连上网会自动接着传。',
  busy: '服务器暂时没处理好，过一会儿会自动再试。',
  locked: '同步码错太多次了，过 1 分钟再试。',
  denied: '同步码不对。',
  off: '服务器还没有开通同步：在 Cloudflare 后台加上 SYNC_CODE 密钥。',
  weak: '服务器上的同步码太短，至少要 12 位，请在后台换一个长的。',
  version: '这台设备上的应用是旧版，联网更新以后再同步。',
  password: '服务器要输一次家长密码：在家长的“设置”里重新连上。这台设备上的记录都在。',
  revoked: '这台设备被取消了授权，正在清掉里面的数据。',
  rejected: '有内容传不上去，请把这句话告诉帮你做应用的人。',
};
