import { describe, expect, it } from 'vitest';
import { assembleLab } from '../src/data/labs/assemble.ts';
import { PATCHES } from '../src/data/labs/looks.ts';
import { phetPage, phetUrl } from '../src/data/labs/phet.ts';
import { findLab, findLabByTitle, LABS, labsFor } from '../src/usecases/content/labs.ts';

/** 数学的操作台都在应用里；科学的是 PhET 的仿真实验，打开时下载 */
const MATH = labsFor('math');

const files = import.meta.glob<string>('../labs/{pages,assets}/*', { eager: true, query: '?raw', import: 'default' });
const names = (folder: string) => Object.keys(files).flatMap((path) => path.split(`../labs/${folder}/`)[1] ?? []).sort();
const read = (path: string) => files[`../labs/${path}`]!;

describe('互动页面', () => {
  it('每个操作台都拼成一份：不引用别的文件，不带侧边目录和返回链接，用到的公共文件都在，也没有多余的', () => {
    const used = new Set<string>();
    for (const { id } of MATH) {
      const [page, part] = id.split('/') as [string, string];
      const html = assembleLab(read(`pages/${page}.html`), part, (name) => {
        used.add(name);
        return read(`assets/${name}`);
      });
      expect(html, id).toContain('Content-Security-Policy');
      expect(html, id).not.toMatch(/(?:src|href)="(?!#|data:)|@import|url\(|侧边目录|class="back-link"/);
      expect(html.match(/<script/g)!.length, id).toBe(html.match(/<\/script>/g)!.length);
    }
    expect([...used].sort()).toEqual(names('assets'));
    expect(names('pages')).toEqual([...new Set(MATH.map(({ id }) => `${id.split('/')[0]}.html`))].sort());
  });

  it('要替换的几处在原文里都正好有一处', () => {
    const pages = names('pages').map((name) => read(`pages/${name}`));
    for (const [from] of PATCHES) expect(pages.reduce((sum, page) => sum + page.split(from).length - 1, 0), from).toBe(1);
  });

  it('公共文件里的 $& 这类写法原样保留', () => {
    const page = '<head><link rel="stylesheet" href="../assets/a.css"></head><section aria-labelledby="lab-title"></section><script src="../assets/b.js"></script>';
    expect(assembleLab(page, 'lab', (name) => (name === 'b.js' ? "x.replace(/a/, '$&$1')" : ''))).toContain("<script>x.replace(/a/, '$&$1')</script>");
  });

  it('页面里没有这个操作台就报错，不显示一张空白', () => {
    expect(() => assembleLab('<head></head>', 'lab', () => '')).toThrow('lab');
  });

  it('按编号和名字找；以前记的是整页，打开它的第一个；空格、全角半角不计较', () => {
    const { id, title } = LABS.find((lab) => lab.page === '认识钟表')!;
    expect([findLab(id), findLab('clock')]).toEqual([expect.objectContaining({ title }), expect.objectContaining({ title })]);
    expect([findLab(undefined), findLab(''), findLab('nothing'), findLabByTitle('')]).toEqual([undefined, undefined, undefined, undefined]);
    expect([findLabByTitle(` ${title}`), findLabByTitle(' 图形的运动(一)')]).toEqual([id, 'motion-1']);
  });
});

describe('科学的仿真实验', () => {
  const sim = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><script>var q=window.location.search;new URLSearchParams(window.location.search)</script></body></html>';

  it('不许连网、不统计，直接打开选的那一页；不写页数的从首页选', () => {
    const page = phetPage(sim, 2);
    expect(page).toMatch(/^<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; [^"]*connect-src data: blob:">/);
    expect(page).not.toContain('location.search');
    const query = '"?yotta=false&allowLinks=false&screens=2"';
    expect(page).toContain(`var q=${query};new URLSearchParams(${query})`);
    expect(phetPage(sim)).toContain('var q="?yotta=false&allowLinks=false";');
    expect(() => phetPage('<html></html>')).toThrow('PhET');
  });

  it('都是科学的，写定了中文版和版本号；数学的操作台里没有', () => {
    const science = labsFor('science');
    expect(science.length).toBeGreaterThan(20);
    for (const lab of science) {
      expect(lab.phet, lab.id).toBeDefined();
      expect(phetUrl(lab.phet!)).toMatch(/^https:\/\/phet\.colorado\.edu\/sims\/html\/[a-z-]+\/\d+\.\d+\.\d+\/[a-z-]+_zh_CN\.html$/);
    }
    expect(MATH.some((lab) => lab.phet)).toBe(false);
    expect(LABS).toHaveLength(MATH.length + science.length);
    expect(findLab('phet-pendulum-lab/length')).toMatchObject({ subject: 'science', phet: { sim: 'pendulum-lab', screen: 1 } });
  });
});
