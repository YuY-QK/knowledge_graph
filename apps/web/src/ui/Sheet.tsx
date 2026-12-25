import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { Icon } from './Icon.tsx';
import { IconButton } from './IconButton.tsx';

interface Props {
  title: string;
  onClose: () => void;
  /** 做题、录音这类场合设为 false，点外面不关 */
  closeOnBackdrop?: boolean;
  /** 屏幕够宽时用更宽的弹层 */
  wide?: boolean;
  /** 内容很少时用窄一点的，比如输密码 */
  narrow?: boolean;
  /** 占满屏幕，里面的内容自己滚动 */
  full?: boolean;
  /** 标题右边、关闭左边的按钮 */
  tools?: ComponentChildren;
  children: ComponentChildren;
}

/**
 * 弹层。要显示就渲染它，要关就不渲染。
 * 用浏览器自带的 dialog：打开时焦点移进来、后面的页面点不到，关掉后焦点回到原处。
 */
export function Sheet({ title, onClose, closeOnBackdrop = true, wide = false, narrow = false, full = false, tools, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const downOnBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  // 内容铺满了整个弹层，目标是 dialog 本身说明点在了外面的遮罩上
  return (
    <dialog
      ref={ref}
      class={full ? 'sheet full' : wide ? 'sheet wide' : narrow ? 'sheet narrow' : 'sheet'}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onClose();
      }}
      onCancel={(event) => {
        // 选文件时点取消也会传到这里，那不是要关弹层
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        downOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (closeOnBackdrop && downOnBackdrop.current && event.target === event.currentTarget) onClose();
      }}
    >
      <div class="sheet-bar">
        <h2 id={titleId}>{title}</h2>
        {tools}
        <IconButton label="关闭" onClick={onClose}>
          <Icon name="close" />
        </IconButton>
      </div>
      <div class="sheet-body">{children}</div>
    </dialog>
  );
}
