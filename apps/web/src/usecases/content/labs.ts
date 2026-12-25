import type { Book, Subject } from '@kg/core';
import pages from '@kg/content/labs.json' with { type: 'json' };
import sciencePages from '@kg/content/science/labs.json' with { type: 'json' };

/** 一个操作台：知识卡片上“动手”打开它，只讲一件事 */
export interface Lab {
  /** 写成“页面/操作台” */
  id: string;
  title: string;
  /** 它在哪一页，整页的名字 */
  page: string;
  book: Book;
  subject: Subject;
  /** 科学的是 PhET 的仿真实验，第一次打开时下载；screen 是直接打开第几页 */
  phet?: { sim: string; version: string; screen?: number };
}

interface LabPage {
  id: string;
  title: string;
  book: Book;
  parts: { id: string; title: string; screen?: number }[];
  sim?: string;
  version?: string;
}

const labsOf = (list: LabPage[], subject: Subject): Lab[] =>
  list.flatMap(({ id, title: page, book, parts, sim, version }) =>
    parts.map((part) => ({
      id: `${id}/${part.id}`, title: part.title, page, book, subject,
      ...(sim !== undefined && version !== undefined && { phet: { sim, version, ...(part.screen !== undefined && { screen: part.screen }) } }),
    })),
  );

export const LABS: Lab[] = [...labsOf(pages as LabPage[], 'math'), ...labsOf(sciencePages as LabPage[], 'science')];

/** 编辑知识点时只列这个学科的 */
export const labsFor = (subject: Subject): Lab[] => LABS.filter((lab) => lab.subject === subject);

/** 用到的 PhET 仿真实验，一个只算一次 */
const SIMS = [...new Map(LABS.flatMap(({ phet }) => (phet ? [[phet.sim, { sim: phet.sim, version: phet.version }] as const] : []))).values()];

const byId = new Map(LABS.map((lab) => [lab.id, lab]));

/** 没选，或者这个版本里没有，都是 undefined。以前记的是整页，打开它的第一个操作台 */
export const findLab = (id: string | undefined): Lab | undefined => (id ? (byId.get(id) ?? LABS.find((lab) => lab.id.startsWith(`${id}/`))) : undefined);

/** 表格里写的是名字，空格和全角半角不计较 */
const plain = (title: string) => title.normalize('NFKC').replace(/[\s。]/g, '');
/** 返回它的编号。以前的表格写的是整页的名字，返回整页的编号 */
export function findLabByTitle(title: string): string | undefined {
  const name = plain(title);
  return LABS.find((lab) => plain(lab.title) === name)?.id ?? (pages as LabPage[]).find((page) => plain(page.title) === name)?.id;
}

/**
 * 取出一个操作台的全部内容。数学的都在应用里，不连网也能打开；
 * 科学的第一次要连网下载，存下以后不连网也能打开
 */
export const openLab = async (id: string): Promise<string> => {
  const phet = findLab(id)?.phet;
  if (phet) {
    const { phetPage, readSim } = await import('../../data/labs/phet.ts');
    return phetPage(await readSim(phet), phet.screen);
  }
  const [page = '', part = ''] = id.split('/');
  return (await import('../../data/labs/pages.ts')).labPage(page, part);
};

/** 科学的仿真实验存了几个在这台设备上 */
export async function savedPhet(): Promise<{ saved: number; total: number }> {
  const { savedSims } = await import('../../data/labs/phet.ts');
  return { saved: (await savedSims(SIMS)).size, total: SIMS.length };
}

/** 把还没存的都下载下来，存在这台设备上。每存好一个告诉一次 */
export async function savePhet(progress: (saved: number) => void): Promise<void> {
  const { phetUrl, readSim, savedSims } = await import('../../data/labs/phet.ts');
  const saved = await savedSims(SIMS);
  for (const sim of SIMS) {
    if (saved.has(phetUrl(sim))) continue;
    await readSim(sim);
    saved.add(phetUrl(sim));
    progress(saved.size);
  }
}
