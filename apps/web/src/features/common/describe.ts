// 把核心规则的结果说成中文；孩子和家长页面共用
import type { Explanation, TellingLevel, LinkKind, MistakeCause, MistakeSource, PassRule, Reason, StarState } from '@kg/core';
import { localDay, viewingSubject } from '../../usecases/family/store.ts';

export { bookName, gradeName } from '@kg/core';

export const SOURCE_NAME: Record<MistakeSource, string> = { quiz: '做题', homework: '作业', exam: '试卷', note: '家长手记' };

/** 错因怎么说；页面一次只看一个学科，英语没有“算” */
export const causeName = (cause: MistakeCause): string => ({ lost: '不会', slip: ['english', 'chinese'].includes(viewingSubject()) ? '写错了' : '算错了', misread: '看错题' })[cause];

/** 讲得怎么样，给家长看的说法 */
export const LEVEL_NAME: Record<TellingLevel, string> = { weak: '薄弱', basic: '基本会', fluent: '熟练' };

/** 等家长来听，还是来看 */
export const waitingLabel = (way: Explanation['way']): string => (way === 'talk' ? '等家长来听' : '等家长来看');

/** 今天的写几点几分，再早写日期 */
export function describeWhen(at: number, now: number): string {
  const date = new Date(at);
  if (localDay(at) === localDay(now)) return `今天 ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (localDay(at) === localDay(now - 86_400_000)) return '昨天';
  const year = date.getFullYear() === new Date(now).getFullYear() ? '' : `${date.getFullYear()}年`;
  return `${year}${date.getMonth() + 1}月${date.getDate()}日`;
}

export const LINK_NAME: Record<LinkKind, string> = { similar: '容易弄混', uses: '用得上', other: '有关系' };

/** 找根源和待复习清单的理由。titleOf 用来把知识点编号换成名字 */
export function describeReason(reason: Reason, titleOf: (id: string) => string): string {
  switch (reason.kind) {
    case 'unlearned':
      return '还没学过';
    case 'ready':
      return '学过，还没点亮';
    case 'dim':
      return `变暗了 ${reason.daysOver} 天`;
    case 'fading':
      return `快变暗了，还能亮 ${reason.daysLeft} 天`;
    case 'mistakes':
      return `有 ${reason.count} 道错题没订正${reason.careless > 0 ? `（${reason.careless === reason.count ? '都' : `${reason.careless} 道`}是算错或看错）` : ''}`;
    case 'hinted':
      return '做错的题像是这里没弄懂';
    case 'rootOf':
      return `可能是「${titleOf(reason.node)}」出错的根源`;
  }
}

/** 列表里名字下面的一句 */
export function describeLight(star: StarState): string {
  switch (star.state) {
    case 'unlearned':
      return '没学';
    case 'ready':
      return '待点亮';
    case 'lit':
      return `还能亮 ${star.daysLeft} 天`;
    case 'dim':
      return `变暗 ${star.daysOver} 天了`;
  }
}

interface StarContext {
  /** 有没有题可做 */
  canQuiz: boolean;
  pass: PassRule;
  /** 没订正的错题数 */
  mistakes: number;
}

/** 知识卡片上的状态说明 */
export function describeStar(star: StarState, { canQuiz, pass, mistakes }: StarContext): string {
  const errors = mistakes > 0 ? `，有 ${mistakes} 道错题还没订正` : '';
  switch (star.state) {
    case 'unlearned':
      return `还没学${errors}`;
    case 'ready':
      if (!canQuiz) return `学过了，讲明白就能点亮它${errors}`;
      return `学过了，${pass === 'one' ? '做题最多错 1 道，或者讲明白，就能点亮它' : '题目都做对，或者讲明白，就能点亮它'}${errors}`;
    case 'lit':
      return `学会了！大约还能亮 ${star.daysLeft} 天${errors}`;
    case 'dim':
      return `变暗了 ${star.daysOver} 天，复习一下让它重新亮起来${errors}`;
  }
}
