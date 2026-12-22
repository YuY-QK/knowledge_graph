// 把核心规则的结果说成中文；孩子和家长页面共用
import type { LinkKind, MistakeSource, PassRule, Reason, StarState } from '@kg/core';

export { bookName, gradeName } from '@kg/core';

export const SOURCE_NAME: Record<MistakeSource, string> = { quiz: '做题', homework: '作业', exam: '试卷', note: '手记' };

/** 如“今天 14:05”“3 月 5 日”；不是今年的写上年份 */
export function describeTime(at: number): string {
  const [date, now] = [new Date(at), new Date()];
  const day = (one: Date) => new Date(one.getFullYear(), one.getMonth(), one.getDate()).getTime();
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  if (days === 0) return `今天 ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (days === 1) return '昨天';
  return `${date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()} 年 `}${date.getMonth() + 1} 月 ${date.getDate()} 日`;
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
      return `有 ${reason.count} 道错题没订正`;
    case 'hinted':
      return '做错的题像是这里没弄懂';
    case 'rootOf':
      return `可能是「${titleOf(reason.node)}」出错的根源`;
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
      if (!canQuiz) return `学过了，还没点亮${errors}`;
      return `学过了，${pass === 'one' ? '做题最多错 1 道就能点亮它' : '题目都做对就能点亮它'}${errors}`;
    case 'lit':
      return `学会了！大约还能亮 ${star.daysLeft} 天${errors}`;
    case 'dim':
      return `变暗了 ${star.daysOver} 天，复习一下让它重新亮起来${errors}`;
  }
}
