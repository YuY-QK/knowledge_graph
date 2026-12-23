import { describe, expect, it } from 'vitest';
import { assembleLab } from '../src/data/labs/assemble.ts';
import { findLab, findLabByTitle, LABS } from '../src/usecases/content/labs.ts';

const files = import.meta.glob<string>('../labs/{pages,assets}/*', { eager: true, query: '?raw', import: 'default' });
const names = (folder: string) => Object.keys(files).flatMap((path) => path.split(`../labs/${folder}/`)[1] ?? []).sort();
const read = (path: string) => files[`../labs/${path}`]!;

describe('互动页面', () => {
  it('每一页都拼成一份：不引用别的文件，不带侧边目录和返回链接，用到的公共文件都在，也没有多余的', () => {
    const used = new Set<string>();
    for (const { id } of LABS) {
      const html = assembleLab(read(`pages/${id}.html`), (name) => {
        used.add(name);
        return read(`assets/${name}`);
      });
      expect(html, id).toContain('Content-Security-Policy');
      expect(html, id).not.toMatch(/(?:src|href)="(?!#|data:)|@import|url\(|侧边目录|class="back-link"/);
      expect(html.match(/<script/g)!.length, id).toBe(html.match(/<\/script>/g)!.length);
    }
    expect([...used].sort()).toEqual(names('assets'));
    expect(names('pages')).toEqual(LABS.map(({ id }) => `${id}.html`).sort());
  });

  it('公共文件里的 $& 这类写法原样保留', () => {
    const page = '<head><link rel="stylesheet" href="../assets/a.css"></head><script src="../assets/b.js"></script>';
    expect(assembleLab(page, (name) => (name === 'b.js' ? "x.replace(/a/, '$&$1')" : ''))).toContain("<script>x.replace(/a/, '$&$1')</script>");
  });

  it('按编号和名字找；空格、全角半角不计较', () => {
    expect(findLab('clock')?.title).toBe('认识钟表');
    expect([findLab(undefined), findLab(''), findLab('nothing'), findLabByTitle('')]).toEqual([undefined, undefined, undefined, undefined]);
    expect(findLabByTitle(' 图形的运动(一)')?.id).toBe('motion-1');
  });
});
