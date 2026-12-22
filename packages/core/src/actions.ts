import type { Change } from './changes.ts';
import { hasOpenTask, type Family, type Kid, type Lock, type TaskKind } from './family.ts';
import { quizPassed, startLevel } from './progress.ts';

/** 一次操作发生的时间和取新编号的办法，由外部传入 */
export interface ActionContext {
  now: number;
  /** 当地日期，如 2026-12-22 */
  day: string;
  newId: () => string;
}

export const MAX_KIDS = 6;
export const MAX_KID_NAME = 8;

/** 昵称不能用时说明原因 */
export function kidNameProblem(name: string): string | null {
  const length = [...name.trim()].length;
  if (length === 0) return '先写个昵称吧';
  return length > MAX_KID_NAME ? `昵称最多 ${MAX_KID_NAME} 个字` : null;
}

export function saveKid({ newId }: ActionContext, family: Family, input: { id?: string; name: string; grade: number }): { id: string; changes: Change[] } {
  const problem = kidNameProblem(input.name);
  if (problem) throw new Error(problem);
  if (input.id === undefined && family.kids.length >= MAX_KIDS) throw new Error(`最多添加 ${MAX_KIDS} 个孩子`);
  const id = input.id ?? newId();
  const fields = { name: input.name.trim(), grade: input.grade };
  const order = Math.max(-1, ...family.kids.map((kid) => kid.order)) + 1;
  return { id, changes: [{ type: 'kid', id, kid: null, fields: input.id === undefined ? { ...fields, order } : fields }] };
}

/** 家长标记学过或没学；只传有变化的 */
export function markLearned(ctx: ActionContext, kid: Pick<Kid, 'id' | 'grade'>, marks: { node: string; nodeGrade: number; learned: boolean }[]): Change[] {
  return marks.map(({ node, nodeGrade, learned }) => ({
    type: 'event',
    id: ctx.newId(),
    kid: kid.id,
    fields: { node, at: ctx.now, day: ctx.day, effect: 'set', learned, level: learned ? startLevel(kid.grade, nodeGrade) : 0 },
  }));
}

/** 同样的任务没做完之前不重复布置 */
export function assignTask(ctx: ActionContext, family: Family, task: { kid: string; node: string; kind: TaskKind }): Change[] {
  if (hasOpenTask(family, task.kid, task.node, task.kind)) return [];
  return [{ type: 'task', id: ctx.newId(), kid: task.kid, fields: { node: task.node, kind: task.kind, at: ctx.now, doneAt: null } }];
}

/** 撤回没做完的任务，包括别的设备上布置的同样的任务 */
export function cancelTask(family: Family, task: { kid: string; node: string; kind: TaskKind }): Change[] {
  return openTasks(family, task).map(({ id }) => ({ type: 'task', id, kid: task.kid, deleted: true }));
}

const openTasks = (family: Family, { kid, node, kind }: { kid: string; node: string; kind: TaskKind }) =>
  family.tasks.filter((task) => task.kid === kid && task.node === node && task.kind === kind && task.doneAt === null);

export interface WrongAnswer {
  /** 给家长看的说明：题目、选了什么、正确答案 */
  text: string;
  root?: string;
}

export interface QuizOutcome {
  passed: boolean;
  allRight: boolean;
  changes: Change[];
}

/**
 * 做完一次测验要存的全部改动，一起存才算数。
 * 只要做完，不管过没过，任务都算完成；全对时订正这个知识点以前的错题。
 */
export function finishQuiz(ctx: ActionContext, family: Family, quiz: { kid: string; node: string; total: number; wrong: WrongAnswer[] }): QuizOutcome {
  const { kid, node, total, wrong } = quiz;
  const allRight = wrong.length === 0;
  const passed = quizPassed(total - wrong.length, total, family.rules.pass);
  const changes = abandonQuiz(ctx, quiz);
  changes.push({ type: 'event', id: ctx.newId(), kid, fields: { node, at: ctx.now, day: ctx.day, effect: passed ? 'pass' : 'none' } });
  for (const { id } of openTasks(family, { kid, node, kind: 'quiz' })) {
    changes.push({ type: 'task', id, kid, fields: { doneAt: ctx.now } });
  }
  if (allRight) {
    for (const mistake of family.mistakes) {
      if (mistake.kid === kid && mistake.node === node && mistake.fixedAt === null) {
        changes.push({ type: 'mistake', id: mistake.id, kid, fields: { fixedAt: ctx.now } });
      }
    }
  }
  return { passed, allRight, changes };
}

/** 中途退出：只记下已经做错的题 */
export function abandonQuiz(ctx: ActionContext, { kid, node, wrong }: { kid: string; node: string; wrong: WrongAnswer[] }): Change[] {
  return wrong.map(({ text, root }) => ({
    type: 'mistake',
    id: ctx.newId(),
    kid,
    fields: { node, source: 'quiz', text, root: root ?? null, at: ctx.now, fixedAt: null },
  }));
}

export const saveLock = ({ salt, hash }: Lock): Change[] => [{ type: 'lock', id: 'parent', kid: null, fields: { salt, hash } }];
