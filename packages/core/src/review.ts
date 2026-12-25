import type { KidView, ReviewItem } from './kid-view.ts';
import { FADING } from './progress.ts';

/** 一次混合复习最多几个知识点，每个做几道 */
export const MIXED_NODES = 5;
export const MIXED_EACH = 2;
/** 只有一个知识点就谈不上混着做，照平常那样单独做 */
export const MIXED_LEAST = 2;

/**
 * 该复习的知识点，最该先做的在前。家长布置了做题的够混着做时，就只做布置的；不够才按待复习清单往下补。
 * 只要学过的：没学的要先看讲解；学过还没点亮的，布置了或者有错题才放进来。
 * tasks 是还没做完的做题任务；usable 说这个知识点有没有能出的题。
 */
export function mixedPool(view: Pick<KidView, 'star' | 'openMistakes' | 'reviewList'>, tasks: readonly string[], usable: (id: string) => boolean): string[] {
  const due = (id: string) => {
    const star = view.star(id);
    return star.state === 'dim' || (star.state === 'lit' && star.glow < FADING) || (star.state !== 'unlearned' && view.openMistakes(id) > 0);
  };
  const assigned = [...new Set(tasks)].filter((id) => view.star(id).state !== 'unlearned' && usable(id));
  if (assigned.length >= MIXED_LEAST) return assigned;
  const listed = view.reviewList().map(({ id }) => id).filter((id) => due(id) && usable(id));
  return [...new Set([...assigned, ...listed])];
}

/** 把几个知识点的题轮着排：每个先出一道，再从头出第二道，同一个知识点的不挨着 */
export function interleave<T>(groups: readonly (readonly T[])[]): T[] {
  const longest = Math.max(0, ...groups.map((group) => group.length));
  return Array.from({ length: longest }, (_, turn) => groups.flatMap((group) => group.slice(turn, turn + 1))).flat();
}

/** 一键布置时先勾上哪几个：清单最前面学过的，连同已经布置的不超过一次混合复习的量 */
export function pickToday(list: readonly ReviewItem[], assigned: number): string[] {
  const learned = list.filter(({ reasons }) => !reasons.some(({ kind }) => kind === 'unlearned'));
  return learned.slice(0, Math.max(0, MIXED_NODES - assigned)).map(({ id }) => id);
}
