export type Pace = 'fast' | 'std' | 'slow';

/** 各等级隔多少天再复习，下标是等级，0 级还没点亮。越记越牢，隔得越久 */
export const PACE_DAYS: Record<Pace, readonly number[]> = {
  fast: [0, 1, 3, 7, 16, 40, 90],
  std: [0, 2, 5, 12, 30, 75, 180],
  slow: [0, 3, 8, 20, 45, 110, 240],
};
/** 一科一天最多轮到几颗复习。排不下的接着亮着，一天一天轮，不会一下子暗一大片 */
export const PACE_DAILY: Record<Pace, number> = { fast: 5, std: 3, slow: 2 };
export const MAX_LEVEL = 6;
/** 不是孩子一次次复习上来的，最多从这一级开始 */
export const START_LEVEL = 5;
const DAY = 86_400_000;
/** 剩余时间不到三成，算快到复习的时间；找根源用 */
export const FADING = 0.3;

/**
 * 一条学习记录，写下后不再改。effect 在当时就定好，以后改“怎样算点亮”不影响历史：
 * pass 通过一次；none 没通过；set 由家长标记学过（level 为起始等级）或没学。
 */
export interface LearningEvent {
  id: string;
  kid: string;
  node: string;
  at: number;
  /** 当地日期，如 2026-12-22；用来判断“同一天只算一次” */
  day: string;
  /** 做了几道、最后答对几道；讲解、家长标记和以前的记录没有 */
  total?: number;
  right?: number;
  effect: { type: 'pass' } | { type: 'none' } | { type: 'set'; learned: boolean; level: number };
}

export interface Progress {
  learned: boolean;
  level: number;
  /** 从什么时候开始算隔了几天：自己通过的，或者学后面的时候用到了它 */
  last: number;
  /** 哪天升的级；一天只升一级 */
  lastDay: string;
  /** 哪天没通过；一天只降一级 */
  missedDay?: string;
  /** 家长标记、摸底点亮的，孩子还没自己做过 */
  marked?: true;
}

/**
 * 从一个孩子的全部学习记录算出每个知识点的进度，和记录到达的先后无关。
 * 没通过降一级：不会因为做错就暗下去，只是早点再来。
 * uses 说做这个知识点时用得上哪几个：做对了，说明那几个也没忘，重新开始算天数，不升级。当天刚做错的不算。
 */
export function foldProgress(events: readonly LearningEvent[], uses: (node: string) => readonly string[] = () => []): Map<string, Progress> {
  const progress = new Map<string, Progress>();
  const unique = new Map(events.map((event) => [event.id, event]));
  const ordered = [...unique.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  for (const { node, at, day, effect } of ordered) {
    const before = progress.get(node);
    if (effect.type === 'none') {
      if (before?.learned && before.missedDay !== day) {
        const { marked: _, ...own } = before;
        progress.set(node, { ...own, level: Math.min(before.level, Math.max(1, before.level - 1)), missedDay: day });
      }
      continue;
    }
    if (effect.type === 'set') {
      const level = effect.learned ? Math.max(0, Math.min(MAX_LEVEL, effect.level)) : 0;
      progress.set(node, { learned: effect.learned, level, last: at, lastDay: day, ...(level > 0 && { marked: true as const }) });
      continue;
    }
    const level = before?.level ?? 0;
    const again = level > 0 && before?.lastDay === day;
    progress.set(node, { learned: true, level: again ? level : Math.min(MAX_LEVEL, level + 1), last: at, lastDay: day });
    for (const id of uses(node)) {
      const used = progress.get(id);
      if (used && used.level > 0 && used.missedDay !== day) progress.set(id, { ...used, last: at });
    }
  }
  return progress;
}

export type StarState =
  | { state: 'unlearned' }
  | { state: 'ready' }
  /** glow 是剩余时间的比例，从 1 到 0。queued 是到时间了，排着队还没轮到 */
  | { state: 'lit'; glow: number; daysLeft: number; queued?: true }
  /** 该复习了 */
  | { state: 'dim'; daysOver: number };

export function starState(progress: Progress | undefined, pace: Pace, now: number): StarState {
  if (!progress?.learned) return { state: 'unlearned' };
  if (progress.level === 0) return { state: 'ready' };
  const span = PACE_DAYS[pace][progress.level]! * DAY;
  const elapsed = Math.max(0, now - progress.last);
  if (elapsed > span) return { state: 'dim', daysOver: Math.max(1, Math.floor((elapsed - span) / DAY)) };
  return { state: 'lit', glow: 1 - elapsed / span, daysLeft: Math.max(1, Math.ceil((span - elapsed) / DAY)) };
}

/** 隔了该隔的几倍时间，大的先复习：刚学的忘得快，晚两天就很急；记牢的晚几天没关系 */
export const overdue = ({ level, last }: Progress, pace: Pace, now: number): number => (now - last) / (PACE_DAYS[pace][level]! * DAY);

export type PassRule = 'all' | 'one';

/** 这次测验够不够点亮。题少于 3 道时必须全对 */
export function quizPassed(right: number, total: number, rule: PassRule): boolean {
  return total > 0 && (right === total || (rule === 'one' && total >= 3 && right === total - 1));
}

/** 家长标记“学过”时的起始等级：低 3 个年级或更多的直接点亮 */
export const startLevel = (kidGrade: number, nodeGrade: number): number => (kidGrade - nodeGrade >= 3 ? START_LEVEL : 0);

/** 最近几天学了什么 */
export interface Study {
  /** 每天做题、讲解了几次，和 days 一一对应 */
  times: number[];
  /** 点亮过的知识点，最近的在前，不重复 */
  lit: string[];
}

/** 只算孩子自己做题、讲解的，家长标记的不算。days 是要看的几个当地日期 */
export function recentStudy(events: readonly LearningEvent[], days: readonly string[]): Study {
  const own = events.filter(({ day, effect }) => effect.type !== 'set' && days.includes(day)).sort((a, b) => b.at - a.at);
  return {
    times: days.map((day) => own.filter((event) => event.day === day).length),
    lit: [...new Set(own.filter(({ effect }) => effect.type === 'pass').map(({ node }) => node))],
  };
}
