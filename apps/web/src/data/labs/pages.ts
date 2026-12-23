// 全部互动页面打成一个文件，第一次点开时才读；离线外壳会提前存好它
import { assembleLab } from './assemble.ts';

const pages = import.meta.glob<string>('../../../labs/pages/*.html', { eager: true, query: '?raw', import: 'default' });
const assets = import.meta.glob<string>('../../../labs/assets/*', { eager: true, query: '?raw', import: 'default' });

function file(files: Record<string, string>, folder: string, name: string): string {
  const found = files[`../../../labs/${folder}/${name}`];
  if (found === undefined) throw new Error(`labs/${folder}/${name}`);
  return found;
}

export const labPage = (page: string, part: string): string => assembleLab(file(pages, 'pages', `${page}.html`), part, (name) => file(assets, 'assets', name));
