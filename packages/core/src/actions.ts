import type { Change, LocalRecord } from './changes.ts';
import { restoreNode } from './edit.ts';
import {
  DEFAULT_RULES, hasOpenTask,
  type ExplainMode, type Explanation, type Family, type Kid, type Lock, type Mistake, type MistakeSource, type Rules, type TaskKind,
} from './family.ts';
import { foldProgress, quizPassed, startLevel } from './progress.ts';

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
  /** 当场补对了一道同类的，直接算订正 */
  fixed?: boolean;
}

export interface QuizOutcome {
  passed: boolean;
  allRight: boolean;
  changes: Change[];
}

/**
 * 做完一次测验要存的全部改动，一起存才算数。
 * 只要做完，不管过没过，任务都算完成；一道都没错过时，订正这个知识点以前的错题。
 * right 是最后答对的题数：做错后当场补对一道同类的，也算答对；wrong 是做错过的每一次，补对了也照记，只是直接算订正。
 * 没学的也能做：孩子点了“我学会了”。没通过就记成学过，等着点亮。
 */
export function finishQuiz(
  ctx: ActionContext, family: Family, quiz: { kid: string; node: string; total: number; right: number; wrong: WrongAnswer[] },
): QuizOutcome {
  const { kid, node, total, right, wrong } = quiz;
  const allRight = wrong.length === 0;
  const passed = quizPassed(right, total, family.rules.pass);
  const changes = abandonQuiz(ctx, quiz);
  const learned = foldProgress(family.events.filter((event) => event.kid === kid)).get(node)?.learned ?? false;
  if (!passed && !learned) {
    changes.push({ type: 'event', id: ctx.newId(), kid, fields: { node, at: ctx.now, day: ctx.day, effect: 'set', learned: true, level: 0 } });
  }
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
  return wrong.map(({ text, root, fixed }) => ({
    type: 'mistake',
    id: ctx.newId(),
    kid,
    fields: { node, source: 'quiz', text, root: root ?? null, at: ctx.now, fixedAt: fixed ? ctx.now : null },
  }));
}

export const saveLock = ({ salt, hash }: Lock): Change[] => [{ type: 'lock', id: 'parent', kid: null, fields: { salt, hash } }];

/** 孩子交了一次讲解。当面讲的不用写字；交了任务就算完成，等家长评价 */
export function submitExplanation(
  ctx: ActionContext, family: Family, { kid, node, mode, text }: { kid: string; node: string; mode: ExplainMode; text: string },
): Change[] {
  if (mode === 'text' && !text.trim()) throw new Error('先写点什么吧');
  return [
    {
      type: 'explanation', id: ctx.newId(), kid,
      fields: { node, mode, text: mode === 'text' ? text.trim() : '', at: ctx.now, status: 'waiting', checks: [], reviewedAt: null },
    },
    ...openTasks(family, { kid, node, kind: 'explain' }).map(({ id }): Change => ({ type: 'task', id, kid, fields: { doneAt: ctx.now } })),
  ];
}

/** 家长评价：讲明白了就点亮；再练练就重新布置 */
export function reviewExplanation(
  ctx: ActionContext, family: Family, { id, kid, node }: Explanation, review: { clear: boolean; checks: Explanation['checks'] },
): Change[] {
  const { clear, checks } = review;
  return [
    { type: 'explanation', id, kid, fields: { status: clear ? 'clear' : 'again', checks: checks.map((check) => ({ ...check })), reviewedAt: ctx.now } },
    // 学习记录用讲解的编号：两位家长都点了通过，也只算一次
    ...(clear
      ? [{ type: 'event', id: `explain-${id}`, kid, fields: { node, at: ctx.now, day: ctx.day, effect: 'pass' } } satisfies Change]
      : assignTask(ctx, family, { kid, node, kind: 'explain' })),
  ];
}

/** 家长记一道错题。text 可以不写，建议写下错成了什么 */
export const addMistake = (ctx: ActionContext, mistake: { kid: string; node: string; source: MistakeSource; text: string }): Change[] => [
  {
    type: 'mistake', id: ctx.newId(), kid: mistake.kid,
    fields: { node: mistake.node, source: mistake.source, text: mistake.text.trim(), root: null, at: ctx.now, fixedAt: null },
  },
];

export const fixMistake = (ctx: ActionContext, { id, kid }: Mistake): Change[] => [{ type: 'mistake', id, kid, fields: { fixedAt: ctx.now } }];
export const removeMistake = ({ id, kid }: Mistake): Change[] => [{ type: 'mistake', id, kid, deleted: true }];

export const saveRule = <K extends keyof Rules>(id: K, value: Rules[K]): Change[] => [{ type: 'rule', id, kid: null, fields: { value } }];

/** 删掉一个孩子和他的全部记录 */
export const eraseKid = (records: Iterable<LocalRecord>, kid: string): Change[] =>
  [...records]
    .filter((record) => !record.deleted && (record.kid === kid || (record.type === 'kid' && record.id === kid)))
    .map(({ type, id, kid: owner }) => ({ type, id, kid: owner, deleted: true }));

/** 清空全部数据，只留 4 位密码。预置知识点的改动和学习规则改回默认：删掉的记录以后就再也改不了了 */
export function eraseAll(records: Iterable<LocalRecord>, preset: ReadonlySet<string>): Change[] {
  return [...records].flatMap((record): Change[] => {
    const { type, id, kid } = record;
    if (record.deleted || type === 'lock') return [];
    if (type === 'node' && preset.has(id)) return restoreNode(id);
    if (type === 'rule') return id in DEFAULT_RULES ? saveRule(id as keyof Rules, DEFAULT_RULES[id as keyof Rules]) : [];
    return [{ type, id, kid, deleted: true }];
  });
}
