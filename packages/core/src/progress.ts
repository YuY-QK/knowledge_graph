export type Pace = 'fast' | 'std' | 'slow';

/** 各等级点亮后能亮的天数，下标是等级，0 级还没点亮 */
export const PACE_DAYS: Record<Pace, readonly number[]> = {
  fast: [0, 1, 2, 4, 8, 16],
  std: [0, 2, 4, 8, 16, 32],
  slow: [0, 3, 6, 12, 24, 48],
};
export const MAX_LEVEL = 5;
const DAY = 86_400_000;
/** 剩余时间不到三成，算“快变暗” */
export const FADING = 0.3;

/**
 * 一条学习记录，写下后不再改。effect 在当时就定好，以后改规则不影响历史：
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
  last: number;
  lastDay: string;
}

/** 从一个孩子的全部学习记录算出每个知识点的进度，和记录到达的先后无关 */
export function foldProgress(events: readonly LearningEvent[]): Map<string, Progress> {
  const progress = new Map<string, Progress>();
  const unique = new Map(events.map((event) => [event.id, event]));
  const ordered = [...unique.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  for (const { node, at, day, effect } of ordered) {
    if (effect.type === 'none') continue;
    const before = progress.get(node);
    if (effect.type === 'set') {
      const level = effect.learned ? Math.max(0, Math.min(MAX_LEVEL, effect.level)) : 0;
      progress.set(node, { learned: effect.learned, level, last: at, lastDay: day });
      continue;
    }
    const level = before?.level ?? 0;
    const again = level > 0 && before?.lastDay === day;
    progress.set(node, { learned: true, level: again ? level : Math.min(MAX_LEVEL, level + 1), last: at, lastDay: day });
  }
  return progress;
}

export type StarState =
  | { state: 'unlearned' }
  | { state: 'ready' }
  /** glow 是剩余时间的比例，从 1 到 0 */
  | { state: 'lit'; glow: number; daysLeft: number }
  | { state: 'dim'; daysOver: number };

export function starState(progress: Progress | undefined, pace: Pace, now: number): StarState {
  if (!progress?.learned) return { state: 'unlearned' };
  if (progress.level === 0) return { state: 'ready' };
  const span = PACE_DAYS[pace][progress.level]! * DAY;
  const elapsed = Math.max(0, now - progress.last);
  if (elapsed > span) return { state: 'dim', daysOver: Math.max(1, Math.floor((elapsed - span) / DAY)) };
  return { state: 'lit', glow: 1 - elapsed / span, daysLeft: Math.max(1, Math.ceil((span - elapsed) / DAY)) };
}

export type PassRule = 'all' | 'one';

/** 这次测验够不够点亮。题少于 3 道时必须全对 */
export function quizPassed(right: number, total: number, rule: PassRule): boolean {
  return total > 0 && (right === total || (rule === 'one' && total >= 3 && right === total - 1));
}

/** 家长标记“学过”时的起始等级：低 3 个年级或更多的直接点亮到最高 */
export const startLevel = (kidGrade: number, nodeGrade: number): number => (kidGrade - nodeGrade >= 3 ? MAX_LEVEL : 0);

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
