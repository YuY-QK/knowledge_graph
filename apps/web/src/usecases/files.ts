// 把文件交给用户。iPad 和手机上弹出系统的分享菜单，可以存到“文件”或发出去；电脑上直接下载

/** cancelled：用户在分享菜单里点了取消，文件没有存 */
export async function saveFile(name: string, content: string | Uint8Array<ArrayBuffer>, type: string): Promise<'saved' | 'cancelled'> {
  const file = new File([content], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'saved';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // 系统不让分享时，换成普通下载
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}
