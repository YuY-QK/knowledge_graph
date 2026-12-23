import type { Book } from '@kg/core';
import labs from '@kg/content/labs.json' with { type: 'json' };

/** 能动手操作的互动页面，知识卡片上的“动手看看”打开它 */
export interface Lab {
  id: string;
  title: string;
  book: Book;
}

export const LABS = labs as Lab[];

const byId = new Map(LABS.map((lab) => [lab.id, lab]));

/** 没选，或者这个版本里没有，都是 undefined */
export const findLab = (id: string | undefined): Lab | undefined => byId.get(id ?? '');

/** 表格里写的是名字，空格和全角半角不计较 */
const plain = (title: string) => title.normalize('NFKC').replace(/[\s。]/g, '');
export const findLabByTitle = (title: string): Lab | undefined => LABS.find((lab) => plain(lab.title) === plain(title));

/** 取出一页的全部内容。页面都在应用里，不连网也能打开 */
export const openLab = async (id: string): Promise<string> => (await import('../../data/labs/pages.ts')).labPage(id);
