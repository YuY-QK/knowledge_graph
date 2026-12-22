import { Sheet } from '../../ui/index.ts';
import type { Dispatch, Overlay } from './state.ts';

/** 所有弹层从这里出。后面的批次按类型换成真正的内容 */
export function Overlays({ overlay, dispatch }: { overlay: Overlay; dispatch: Dispatch }) {
  const close = () => dispatch({ type: 'closeOverlay' });
  switch (overlay.type) {
    case 'quiz':
      return (
        <Sheet title="做题" closeOnBackdrop={false} onClose={close}>
          <p>做题页还没做好。</p>
        </Sheet>
      );
    // 密码、孩子资料、学到哪了：内容做好之前没有打开它们的入口
    default:
      return null;
  }
}
