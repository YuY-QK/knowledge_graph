// 家长看的学习情况：最近几天学得怎么样，哪里薄弱。规则见 PRD 6.14
import { causeCounts, type Mistake, type MistakeCause } from './family.ts';
import type { KidView, RootCause } from './kid-view.ts';
import { recentStudy, type LearningEvent, type StarState } from './progress.ts';

export interface DayWork {
  day: string;
  /** 做题、讲解了几次 */
  times: number;
  /** 做了几道题；以前的记录没存题数，是 null */
  questions: number | null;
}

export interface WeakSpot {
  node: string;
  /** 这段时间错了几道，其中算错、看错的几道 */
  wrong: number;
  careless: number;
  /** 还没订正的，不限时间 */
  open: number;
  star: StarState;
  /** 最可能的根源 */
  root: RootCause | null;
}

export interface StudyReport {
  days: DayWork[];
  active: number;
  /** 第一次点亮的，和再往前同样长的一段比 */
  lit: number;
  litBefore: number;
  wrong: number;
  fixed: number;
  causes: Record<MistakeCause | 'none', number>;
  /** 现在变暗的 */
  dim: number;
  /** 最薄弱的在前。学得太少时是 null，不下结论 */
  weak: WeakSpot[] | null;
  /** 补这一个，能帮到最多的错题 */
  advice: { node: string; mistakes: number } | null;
}

const MAX_WEAK = 3;
/** 至少做过几次，才说得出哪里薄弱 */
const ENOUGH = 3;

export interface ReportInput {
  /** 都只有这个孩子的 */
  events: readonly LearningEvent[];
  mistakes: readonly Mistake[];
  view: KidView;
  /** 要看的几天，和再往前同样多的几天 */
  days: readonly string[];
  before: readonly string[];
  dayOf: (at: number) => string;
}

export function studyReport({ events, mistakes, view, days, before, dayOf }: ReportInput): StudyReport {
  const study = recentStudy(events, days);
  const first = new Map<string, LearningEvent>();
  for (const event of [...events].sort((a, b) => a.at - b.at)) if (event.effect.type === 'pass' && !first.has(event.node)) first.set(event.node, event);
  const litIn = (range: readonly string[]) => [...first.values()].filter(({ day }) => range.includes(day)).length;
  const mine = mistakes.filter((one) => view.visible.includes(one.node));
  const recent = mine.filter(({ at }) => days.includes(dayOf(at)));

  const spots = new Map<string, WeakSpot & { score: number }>();
  for (const node of view.visible) {
    const wrongs = recent.filter((one) => one.node === node);
    const careless = wrongs.filter(({ cause }) => cause === 'slip' || cause === 'misread').length;
    const open = view.openMistakes(node);
    const star = view.star(node);
    const dim = star.state === 'dim' ? 1 + Math.min(star.daysOver, 30) / 30 : 0;
    // 只错一道、又订正了的，不算薄弱
    if (open === 0 && wrongs.length < 2 && dim === 0) continue;
    const lost = wrongs.length > careless || (open > 0 && wrongs.length === 0);
    spots.set(node, {
      node, wrong: wrongs.length, careless, open, star, root: (lost && view.roots(node)[0]) || null,
      score: 2 * open + (wrongs.length - careless) + careless / 2 + dim,
    });
  }
  const ranked = [...spots.values()].sort((a, b) => b.score - a.score);
  const helps = new Map<string, number>();
  for (const { root, wrong, open } of ranked) if (root) helps.set(root.id, (helps.get(root.id) ?? 0) + Math.max(wrong, open));
  const best = [...helps].sort((a, b) => b[1] - a[1])[0];
  const enough = study.times.reduce((sum, times) => sum + times, 0) >= ENOUGH || recent.length >= ENOUGH;

  return {
    days: days.map((day, i) => {
      const quizzes = events.filter((event) => event.day === day && event.total !== undefined);
      const times = study.times[i]!;
      return { day, times, questions: times > 0 && quizzes.length === 0 ? null : quizzes.reduce((sum, { total }) => sum + total!, 0) };
    }),
    active: study.times.filter((times) => times > 0).length,
    lit: litIn(days),
    litBefore: litIn(before),
    wrong: recent.length,
    fixed: recent.filter(({ fixedAt }) => fixedAt !== null).length,
    causes: recent.reduce((sum, one) => ({ ...sum, [one.cause ?? 'none']: sum[one.cause ?? 'none'] + 1 }), causeCounts([], '', 0)),
    dim: view.visible.filter((id) => view.star(id).state === 'dim').length,
    weak: enough ? ranked.slice(0, MAX_WEAK).map(({ score: _, ...spot }) => spot) : null,
    advice: enough && best && best[1] >= 2 ? { node: best[0], mistakes: best[1] } : null,
  };
}
