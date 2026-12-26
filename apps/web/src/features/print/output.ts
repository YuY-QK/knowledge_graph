// 把预览里的那份纸打印出来，或者存成一个网页文件
import { saveFile } from '../../usecases/files.ts';

const HOST = 'print-root';

/** 打印时页面上只留它，见 paper.css 里的 @media print */
export function clearPrint(): void {
  document.querySelectorAll(`.${HOST}`).forEach((old) => old.remove());
}

export function printPaper(paper: HTMLElement): void {
  clearPrint();
  const host = document.createElement('div');
  host.className = HOST;
  host.append(paper.cloneNode(true));
  document.body.append(host);
  // 打印窗口用标题当文件名
  window.print();
}

/** 应用现在用着的样式，一起写进文件，没有网也能打开 */
const styles = () => [...document.styleSheets].map((sheet) => [...sheet.cssRules].map((rule) => rule.cssText).join('\n')).join('\n').replaceAll('</', '<\\/');

export const savePaper = (paper: HTMLElement, name: string): Promise<'saved' | 'cancelled'> =>
  saveFile(
    `${name}.html`,
    `<!doctype html><html lang="zh-CN" class="print-file"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title><style>${styles()}</style></head><body><div class="${HOST}">${paper.outerHTML}</div></body></html>`,
    'text/html',
  );
