import type { Change, LocalRecord } from './changes.ts';
import { restoreNode } from './edit.ts';
import { DEFAULT_RULES, hasOpenTask, type Family, type Kid, type Lock, type MistakeCause, type MistakeQuestion, type MistakeSource, type Rules, type TaskKind } from './family.ts';
import type { Json } from './records.ts';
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

/** 一次布置几项 */
export const assignTasks = (ctx: ActionContext, family: Family, tasks: readonly { kid: string; node: string; kind: TaskKind }[]): Change[] =>
  tasks.flatMap((task) => assignTask(ctx, family, task));

/** 撤回没做完的任务，包括别的设备上布置的同样的任务 */
export function cancelTask(family: Family, task: { kid: string; node: string; kind: TaskKind }): Change[] {
  return openTasks(family, task).map(({ id }) => ({ type: 'task', id, kid: task.kid, deleted: true }));
}

export const openTasks = (family: Family, { kid, node, kind }: { kid: string; node: string; kind: TaskKind }) =>
  family.tasks.filter((task) => task.kid === kid && task.node === node && task.kind === kind && task.doneAt === null);

export interface WrongAnswer {
  /** 错题记录的编号：答错当场就存，后面补对了、标了错因还改这一条 */
  id?: string;
  /** 给家长看的说明：题目、选了什么、正确答案 */
  text: string;
  root?: string;
  /** 当场补对了一道同类的，直接算订正 */
  fixed?: boolean;
  /** 孩子自己标的错因 */
  cause?: MistakeCause;
  /** 题目的样子，打印时用 */
  asked?: MistakeQuestion;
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
  const changes = noteWrong(ctx, family, quiz);
  const learned = foldProgress(family.events.filter((event) => event.kid === kid)).get(node)?.learned ?? false;
  if (!passed && !learned) {
    changes.push({ type: 'event', id: ctx.newId(), kid, fields: { node, at: ctx.now, day: ctx.day, effect: 'set', learned: true, level: 0 } });
  }
  changes.push({ type: 'event', id: ctx.newId(), kid, fields: { node, at: ctx.now, day: ctx.day, effect: passed ? 'pass' : 'none', total, right } });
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

/** 一次做题里属于一个知识点的那几道 */
export interface QuizPart {
  node: string;
  total: number;
  right: number;
  wrong: WrongAnswer[];
  /** 这个知识点的题都答过了；中途退出时有的还没有 */
  done: boolean;
}

/**
 * 几个知识点混着做：每个知识点分开算，和单独做一组是同样的规则。
 * 中途退出时，题都答过的照算，没答完的只记做错的。passed 是通过了的知识点。
 */
export function finishParts(ctx: ActionContext, family: Family, kid: string, parts: readonly QuizPart[]): { passed: string[]; changes: Change[] } {
  const passed: string[] = [];
  const changes = parts.flatMap(({ done, ...part }) => {
    if (!done) return noteWrong(ctx, family, { kid, ...part });
    const outcome = finishQuiz(ctx, family, { kid, ...part });
    if (outcome.passed) passed.push(part.node);
    return outcome.changes;
  });
  return { passed, changes };
}

/** 记下做错的题。已经存过的只写变了的：后来补对了、标了错因 */
export function noteWrong(ctx: ActionContext, family: Family, { kid, node, wrong }: { kid: string; node: string; wrong: WrongAnswer[] }): Change[] {
  return wrong.flatMap(({ id, text, root, fixed, cause = null, asked }): Change[] => {
    const saved = id === undefined ? undefined : family.mistakes.find((one) => one.id === id);
    if (saved) {
      const fields = { ...(saved.cause !== cause && { cause }), ...(fixed && saved.fixedAt === null && { fixedAt: ctx.now }) };
      return Object.keys(fields).length > 0 ? [{ type: 'mistake', id: saved.id, kid, fields }] : [];
    }
    return [{
      type: 'mistake',
      id: id ?? ctx.newId(),
      kid,
      fields: { node, source: 'quiz', text, root: root ?? null, cause, at: ctx.now, fixedAt: fixed ? ctx.now : null, ...(asked && { asked: asked as unknown as Json }) },
    }];
  });
}

/** 家长手工记一道错题；题目可以不写 */
export function recordMistake(
  ctx: ActionContext, mistake: { kid: string; node: string; source: Exclude<MistakeSource, 'quiz'>; text: string; cause?: MistakeCause | null },
): Change[] {
  const { kid, node, source, text, cause = null } = mistake;
  return [{ type: 'mistake', id: ctx.newId(), kid, fields: { node, source, text: text.trim(), root: null, cause, at: ctx.now, fixedAt: null } }];
}

/** 家长点“已订正”；已经订正过或删掉了就不动 */
export function fixMistake(ctx: ActionContext, family: Family, id: string): Change[] {
  const mistake = family.mistakes.find((one) => one.id === id);
  if (!mistake || mistake.fixedAt !== null) return [];
  return [{ type: 'mistake', id, kid: mistake.kid, fields: { fixedAt: ctx.now } }];
}

/** 改错因；null 是不标 */
export function markCause(family: Family, id: string, cause: MistakeCause | null): Change[] {
  const mistake = family.mistakes.find((one) => one.id === id);
  if (!mistake || mistake.cause === cause) return [];
  return [{ type: 'mistake', id, kid: mistake.kid, fields: { cause } }];
}

/** 删掉记错的 */
export function deleteMistake(family: Family, id: string): Change[] {
  const mistake = family.mistakes.find((one) => one.id === id);
  return mistake ? [{ type: 'mistake', id, kid: mistake.kid, deleted: true }] : [];
}

export const saveLock = ({ salt, hash }: Lock): Change[] => [{ type: 'lock', id: 'parent', kid: null, fields: { salt, hash } }];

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
