import type { LocalRecord } from './changes.ts';
import type { LearningEvent, Pace, PassRule } from './progress.ts';
import type { Json } from './records.ts';

export interface Kid {
  id: string;
  name: string;
  grade: number;
  order: number;
}

export type TaskKind = 'quiz' | 'explain';

export interface Task {
  id: string;
  kid: string;
  node: string;
  kind: TaskKind;
  at: number;
  doneAt: number | null;
}

export type MistakeSource = 'quiz' | 'homework' | 'exam' | 'note';

export interface Mistake {
  id: string;
  kid: string;
  node: string;
  source: MistakeSource;
  text: string;
  /** 做错的选项指向的更早的知识点 */
  root: string | null;
  at: number;
  fixedAt: number | null;
}

/** 当面讲：不用写字，家长听完再评价；写下来：打字、粘贴或家长代打 */
export type ExplainWay = 'talk' | 'text';
export type ExplainResult = 'pass' | 'again';

/** 评价时的一条要点。原文一起存，以后改了要点，旧评价仍看得懂 */
export interface PointCheck {
  text: string;
  ok: boolean;
}

/** 孩子讲过的一次 */
export interface Explanation {
  id: string;
  kid: string;
  node: string;
  way: ExplainWay;
  /** 当面讲时是空的 */
  text: string;
  at: number;
  /** 还没评价时是 null */
  review: { result: ExplainResult; checks: PointCheck[]; at: number } | null;
}

export interface Rules {
  quizCount: number;
  pass: PassRule;
  pace: Pace;
}

export const DEFAULT_RULES: Rules = { quizCount: 3, pass: 'all', pace: 'std' };

/** 4 位密码的校验值，只防误点，不算安全措施 */
export interface Lock {
  salt: string;
  hash: string;
}

/** 从记录里读出来的全家数据 */
export interface Family {
  kids: Kid[];
  events: LearningEvent[];
  tasks: Task[];
  mistakes: Mistake[];
  explanations: Explanation[];
  rules: Rules;
  lock: Lock | null;
  /** 格式不对、没法读的记录数；不为 0 时要提示 */
  unreadable: number;
}

type Fields = Record<string, Json | undefined>;

class Unreadable extends Error {}
const text = (fields: Fields, key: string): string => {
  const value = fields[key];
  if (typeof value !== 'string') throw new Unreadable(key);
  return value;
};
const num = (fields: Fields, key: string): number => {
  const value = fields[key];
  if (typeof value !== 'number') throw new Unreadable(key);
  return value;
};
const optional = <T>(fields: Fields, key: string, read: (fields: Fields, key: string) => T): T | null =>
  fields[key] === undefined || fields[key] === null ? null : read(fields, key);
const oneOf = <T extends string>(fields: Fields, key: string, allowed: readonly T[]): T => {
  const value = text(fields, key);
  const found = allowed.find((item) => item === value);
  if (found === undefined) throw new Unreadable(key);
  return found;
};

function readEffect(fields: Fields): LearningEvent['effect'] {
  const type = oneOf(fields, 'effect', ['pass', 'none', 'set']);
  if (type !== 'set') return { type };
  return { type, learned: fields['learned'] === true, level: num(fields, 'level') };
}

function readChecks({ checks }: Fields): PointCheck[] {
  if (!Array.isArray(checks)) throw new Unreadable('checks');
  return checks.map((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) throw new Unreadable('checks');
    return { text: text(item, 'text'), ok: item['ok'] === true };
  });
}

/** 把记录整理成全家数据。孩子已经不在的记录不算 */
export function readFamily(records: Iterable<LocalRecord>): Family {
  const family: Family = { kids: [], events: [], tasks: [], mistakes: [], explanations: [], rules: { ...DEFAULT_RULES }, lock: null, unreadable: 0 };
  const live = [...records].filter((record) => !record.deleted);
  const read = (type: string, take: (id: string, kid: string, fields: Fields) => void) => {
    for (const record of live) {
      if (record.type !== type) continue;
      try {
        take(record.id, record.kid ?? '', record.fields);
      } catch (error) {
        if (!(error instanceof Unreadable)) throw error;
        family.unreadable += 1;
      }
    }
  };

  read('kid', (id, _, f) => family.kids.push({ id, name: text(f, 'name'), grade: num(f, 'grade'), order: num(f, 'order') }));
  family.kids.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  const known = new Set(family.kids.map((kid) => kid.id));

  read('event', (id, kid, f) => {
    if (known.has(kid)) family.events.push({ id, kid, node: text(f, 'node'), at: num(f, 'at'), day: text(f, 'day'), effect: readEffect(f) });
  });
  read('task', (id, kid, f) => {
    if (!known.has(kid)) return;
    family.tasks.push({ id, kid, node: text(f, 'node'), kind: oneOf(f, 'kind', ['quiz', 'explain']), at: num(f, 'at'), doneAt: optional(f, 'doneAt', num) });
  });
  read('mistake', (id, kid, f) => {
    if (!known.has(kid)) return;
    family.mistakes.push({
      id, kid, node: text(f, 'node'), source: oneOf(f, 'source', ['quiz', 'homework', 'exam', 'note']), text: text(f, 'text'),
      root: optional(f, 'root', text), at: num(f, 'at'), fixedAt: optional(f, 'fixedAt', num),
    });
  });
  read('explanation', (id, kid, f) => {
    if (!known.has(kid)) return;
    const result = optional<ExplainResult>(f, 'result', (fields, key) => oneOf(fields, key, ['pass', 'again']));
    family.explanations.push({
      id, kid, node: text(f, 'node'), way: oneOf(f, 'way', ['talk', 'text']), text: text(f, 'text'), at: num(f, 'at'),
      review: result === null ? null : { result, checks: readChecks(f), at: num(f, 'reviewedAt') },
    });
  });
  read('rule', (id, _, f) => {
    if (id === 'quizCount') family.rules.quizCount = num(f, 'value');
    if (id === 'pass') family.rules.pass = oneOf(f, 'value', ['all', 'one']);
    if (id === 'pace') family.rules.pace = oneOf(f, 'value', ['fast', 'std', 'slow']);
  });
  read('lock', (_, __, f) => (family.lock = { salt: text(f, 'salt'), hash: text(f, 'hash') }));
  for (const list of [family.tasks, family.mistakes, family.explanations]) list.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  return family;
}

/** 首页和待办显示的任务：没做完的，加上今天做完的；同样的任务只留一个 */
export function currentTasks(family: Family, kid: string, isToday: (at: number) => boolean): Task[] {
  const seen = new Set<string>();
  return family.tasks.filter((task) => {
    if (task.kid !== kid || (task.doneAt !== null && !isToday(task.doneAt))) return false;
    const key = `${task.node}|${task.kind}|${task.doneAt === null}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const hasOpenTask = (family: Family, kid: string, node: string, kind: TaskKind): boolean =>
  family.tasks.some((task) => task.kid === kid && task.node === node && task.kind === kind && task.doneAt === null);
