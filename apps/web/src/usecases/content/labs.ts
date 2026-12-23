import type { Book } from '@kg/core';
import pages from '@kg/content/labs.json' with { type: 'json' };

/** 一个操作台：知识卡片上“动手”打开它，只讲一件事 */
export interface Lab {
  /** 写成“页面/操作台” */
  id: string;
  title: string;
  /** 它在哪一页，整页的名字 */
  page: string;
  book: Book;
}

interface LabPage {
  id: string;
  title: string;
  book: Book;
  parts: { id: string; title: string }[];
}

export const LABS: Lab[] = (pages as LabPage[]).flatMap(({ id, title: page, book, parts }) => parts.map((part) => ({ id: `${id}/${part.id}`, title: part.title, page, book })));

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

/** 取出一个操作台的全部内容。都在应用里，不连网也能打开 */
export const openLab = async (id: string): Promise<string> => {
  const [page = '', part = ''] = id.split('/');
  return (await import('../../data/labs/pages.ts')).labPage(page, part);
};
