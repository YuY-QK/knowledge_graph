import type { LocalRecord } from './changes.ts';
import type { AnswerCase, Book, LessonPart, NodePatch, Subject, QuestionDoc, QuizSpec, TemplateBody, TemplateDoc, TemplateNumber, VisualSpec, Sentence, Word } from './content.ts';
import type { LearningEvent, Pace, PassRule } from './progress.ts';
import type { Json } from './records.ts';
import type { Route, RouteStep } from './route.ts';
import { SUBJECTS } from './subject.ts';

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

/** 错因：不会；会做但算错了；看错了题 */
export type MistakeCause = 'lost' | 'slip' | 'misread';

/** 做错时题目的样子，打印出来能重做一遍 */
export interface MistakeQuestion {
  prompt: string;
  /** 选择题的选项，按当时的先后；自己填的没有 */
  options?: { value: string; figure?: string }[];
  /** 题图的编号 */
  figure?: string;
  visual?: VisualSpec;
}

export interface Mistake {
  id: string;
  kid: string;
  node: string;
  source: MistakeSource;
  text: string;
  /** 做错的选项指向的更早的知识点 */
  root: string | null;
  /** 没标就是 null，当作不会 */
  cause: MistakeCause | null;
  at: number;
  fixedAt: number | null;
  /** 只有在应用里做错的有；早先存的没有 */
  asked?: MistakeQuestion;
}

/** 当面讲：不用写字，家长听完再评价；写下来：打字、粘贴或家长代打 */
export type ExplainWay = 'talk' | 'text';
export type ExplainResult = 'pass' | 'again';

/** 评价时的一条要点。原文一起存，以后改了要点，旧评价仍看得懂 */
export interface PointCheck {
  text: string;
  ok: boolean;
  /** 讲错了。ok 和它都没有的，是没讲到 */
  wrong?: true;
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
  review: { result: ExplainResult; /** 讲明白了，而且很熟 */ fluent?: true; checks: PointCheck[]; at: number } | null;
}

/** 摸底时答的一道题。题目和答案的原文一起存，以后改了内容，结果仍看得懂 */
export interface PlacementAnswer {
  node: string;
  prompt: string;
  /** 选了或填了什么；说“不会”时是空的 */
  given: string;
  answer: string;
  result: 'right' | 'wrong' | 'skip';
  /** 自己填的，不会是猜对的 */
  sure: boolean;
  /** 这个知识点没有别的题可换了 */
  final: boolean;
}

/** 一次摸底：从 book 这一册考起，往前找没学牢的 */
export interface Placement {
  id: string;
  kid: string;
  /** 加学科以前布置的没写，是数学 */
  subject: Subject;
  book: Book;
  at: number;
  /** 一共最多几道题 */
  limit: number;
  answers: PlacementAnswer[];
  doneAt: number | null;
  /** 家长看过结果、更新了星星的时间 */
  appliedAt: number | null;
}

/** 一个知识点的预习 */
export interface Prep {
  id: string;
  kid: string;
  node: string;
  at: number;
  /** 还没预习是 null */
  doneAt: number | null;
  /** 哪里没看懂，上课带着听；都看懂了是空的 */
  doubt: string;
}

/** similar 容易弄混；uses 用得上；other 有别的关系 */
export type LinkKind = 'similar' | 'uses' | 'other';

/** 两个知识点之间的普通连线，不影响找根源 */
export interface Link {
  id: string;
  from: string;
  to: string;
  kind: LinkKind;
  text: string;
}

/** 家长给知识点加的补充 */
export interface Note {
  id: string;
  node: string;
  text: string;
  at: number;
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
  placements: Placement[];
  preps: Prep[];
  routes: Route[];
  /** 家长对知识点的改动 */
  patches: NodePatch[];
  questions: QuestionDoc[];
  /** 自己做的模板，按先后排好 */
  templates: TemplateDoc[];
  links: Link[];
  notes: Note[];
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

const list = <T>(fields: Fields, key: string, read: (item: Json) => T | undefined): T[] => {
  const value = fields[key];
  if (!Array.isArray(value)) throw new Unreadable(key);
  return value.map((item) => {
    const found = read(item);
    if (found === undefined) throw new Unreadable(key);
    return found;
  });
};
const strings = (fields: Fields, key: string) => list(fields, key, (item) => (typeof item === 'string' ? item : undefined));
const record = (value: Json | undefined): value is Record<string, Json> => typeof value === 'object' && value !== null && !Array.isArray(value);

function readBook(fields: Fields, key: string): Book {
  const value = fields[key];
  if (!record(value) || !Number.isInteger(value['grade']) || (value['term'] !== 1 && value['term'] !== 2)) throw new Unreadable(key);
  return value as unknown as Book;
}

const readQuiz = (item: Json): QuizSpec | undefined =>
  record(item) && typeof item['template'] === 'string' && record(item['params']) ? (item as unknown as QuizSpec) : undefined;

const readPart = (item: Json): LessonPart | undefined =>
  record(item) && typeof item['title'] === 'string' && typeof item['text'] === 'string' ? { title: item['title'], text: item['text'] } : undefined;

const readSentence = (item: Json): Sentence | undefined =>
  record(item) && typeof item['en'] === 'string' && typeof item['zh'] === 'string' ? { en: item['en'], zh: item['zh'] } : undefined;

const readWord = (item: Json): Word | undefined => {
  const word = readSentence(item);
  if (!word || !record(item)) return undefined;
  const { ipa, example, spell, gap } = item;
  const sentence = example === undefined ? undefined : readSentence(example);
  return {
    ...word, ...(typeof ipa === 'string' && { ipa }), ...(sentence && { example: sentence }),
    ...(spell === true && { spell: true as const }), ...(typeof gap === 'string' && { gap }),
  };
};

const readVisual = (fields: Fields, key: string): VisualSpec => {
  const visual = fields[key];
  if (!record(visual) || typeof visual['type'] !== 'string') throw new Unreadable(key);
  return visual as VisualSpec;
};

const readNumber = (item: Json): TemplateNumber | undefined =>
  record(item) && ['letter', 'label', 'unit'].every((key) => typeof item[key] === 'string') && ['min', 'max', 'places'].every((key) => typeof item[key] === 'number')
    ? (item as unknown as TemplateNumber)
    : undefined;

function readTemplateBody(fields: Fields): TemplateBody {
  const f = fields['body'];
  if (!record(f)) throw new Unreadable('body');
  const kind = oneOf(f, 'kind', ['number', 'formula', 'pairs']);
  if (kind === 'pairs') {
    const pairs = list(f, 'pairs', (item) => (record(item) && typeof item['left'] === 'string' && typeof item['right'] === 'string' ? { left: item['left'], right: item['right'] } : undefined));
    return { kind, pairs, ask: text(f, 'ask'), back: text(f, 'back') };
  }
  // 后加的几项，早先存的模板里没有
  const shared = {
    numbers: list(f, 'numbers', readNumber), rules: text(f, 'rules'), visual: optional(f, 'visual', readVisual),
    fill: f['fill'] === true, lowest: f['lowest'] === true, negative: f['negative'] === true,
  };
  const readCase = (item: Json): AnswerCase | undefined =>
    record(item) && typeof item['when'] === 'string' && typeof item['answer'] === 'string' ? { when: item['when'], answer: item['answer'] } : undefined;
  return kind === 'formula'
    ? { kind, formula: text(f, 'formula'), unit: text(f, 'unit'), ...shared }
    : {
        kind, prompt: text(f, 'prompt'), answer: text(f, 'answer'), cases: f['cases'] === undefined ? [] : list(f, 'cases', readCase),
        wrong: strings(f, 'wrong'), hint: text(f, 'hint'), ...shared,
      };
}

const readAnswer = (item: Json): PlacementAnswer | undefined => {
  if (!record(item) || !['node', 'prompt', 'given', 'answer'].every((key) => typeof item[key] === 'string')) return undefined;
  if (!['right', 'wrong', 'skip'].includes(item['result'] as string)) return undefined;
  return { ...(item as unknown as PlacementAnswer), sure: item['sure'] === true, final: item['final'] === true };
};

const readStep = (item: Json): RouteStep | undefined =>
  record(item) && ['placement', 'review', 'mend', 'learn', 'explain'].includes(item['kind'] as string) && typeof item['at'] === 'number' &&
  Array.isArray(item['nodes']) && item['nodes'].every((node) => typeof node === 'string')
    ? { kind: item['kind'] as RouteStep['kind'], nodes: item['nodes'] as string[], at: item['at'], assigned: item['assigned'] === true }
    : undefined;

/** 只影响打印，读不出来就当没有，错题照样在 */
function readAsked(value: Json | undefined): MistakeQuestion | undefined {
  if (!record(value) || typeof value['prompt'] !== 'string') return undefined;
  const { prompt, options, figure, visual } = value;
  const choices = Array.isArray(options)
    ? options.flatMap((item) => (record(item) && typeof item['value'] === 'string' ? [{ value: item['value'], ...(typeof item['figure'] === 'string' && { figure: item['figure'] }) }] : []))
    : [];
  return {
    prompt,
    ...(choices.length > 0 && { options: choices }),
    ...(typeof figure === 'string' && { figure }),
    ...(record(visual) && typeof visual['type'] === 'string' && { visual: visual as VisualSpec }),
  };
}

/** 每个字段都可以没有；null 表示又改回了预置的 */
function readPatch(id: string, f: Fields): NodePatch {
  const fields: NodePatch['fields'] = {};
  const has = (key: string) => f[key] !== undefined && f[key] !== null;
  if (has('title')) fields.title = text(f, 'title');
  if (has('book')) fields.book = readBook(f, 'book');
  if (has('subject')) fields.subject = oneOf(f, 'subject', SUBJECTS.map(({ id }) => id));
  if (has('requires')) fields.requires = strings(f, 'requires');
  if (has('summary')) fields.summary = text(f, 'summary');
  if (has('example')) fields.example = text(f, 'example');
  if (has('keyPoints')) fields.keyPoints = strings(f, 'keyPoints');
  if (has('lesson')) fields.lesson = list(f, 'lesson', readPart);
  if (has('keywords')) fields.keywords = strings(f, 'keywords');
  if (has('telling')) fields.telling = text(f, 'telling');
  if (has('quizzes')) fields.quizzes = list(f, 'quizzes', readQuiz);
  if (has('words')) fields.words = list(f, 'words', readWord);
  if (has('sentences')) fields.sentences = list(f, 'sentences', readSentence);
  if (has('order')) fields.order = num(f, 'order');
  if (has('visual')) fields.visual = readVisual(f, 'visual');
  if (has('lab')) fields.lab = text(f, 'lab');
  if (has('dropped')) fields.dropped = strings(f, 'dropped');
  return { id, fields, hidden: f['hidden'] === true, ...(has('of') && { of: text(f, 'of') }) };
}

function readEffect(fields: Fields): LearningEvent['effect'] {
  const type = oneOf(fields, 'effect', ['pass', 'none', 'set']);
  if (type !== 'set') return { type };
  return { type, learned: fields['learned'] === true, level: num(fields, 'level') };
}

function readChecks({ checks }: Fields): PointCheck[] {
  if (!Array.isArray(checks)) throw new Unreadable('checks');
  return checks.map((item) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) throw new Unreadable('checks');
    return { text: text(item, 'text'), ok: item['ok'] === true, ...(item['wrong'] === true && item['ok'] !== true && { wrong: true as const }) };
  });
}

/** 把记录整理成全家数据。孩子已经不在的记录不算 */
export function readFamily(records: Iterable<LocalRecord>): Family {
  const family: Family = {
    kids: [], events: [], tasks: [], mistakes: [], explanations: [], placements: [], preps: [], routes: [], patches: [], questions: [], templates: [], links: [], notes: [],
    rules: { ...DEFAULT_RULES }, lock: null, unreadable: 0,
  };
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
    if (!known.has(kid)) return;
    const [total, right] = [optional(f, 'total', num), optional(f, 'right', num)];
    family.events.push({ id, kid, node: text(f, 'node'), at: num(f, 'at'), day: text(f, 'day'), effect: readEffect(f), ...(total !== null && right !== null && { total, right }) });
  });
  read('task', (id, kid, f) => {
    if (!known.has(kid)) return;
    family.tasks.push({ id, kid, node: text(f, 'node'), kind: oneOf(f, 'kind', ['quiz', 'explain']), at: num(f, 'at'), doneAt: optional(f, 'doneAt', num) });
  });
  read('mistake', (id, kid, f) => {
    if (!known.has(kid)) return;
    const asked = readAsked(f['asked']);
    family.mistakes.push({
      id, kid, node: text(f, 'node'), source: oneOf(f, 'source', ['quiz', 'homework', 'exam', 'note']), text: text(f, 'text'),
      root: optional(f, 'root', text), cause: optional<MistakeCause>(f, 'cause', (fields, key) => oneOf(fields, key, ['lost', 'slip', 'misread'])), at: num(f, 'at'), fixedAt: optional(f, 'fixedAt', num),
      ...(asked && { asked }),
    });
  });
  read('explanation', (id, kid, f) => {
    if (!known.has(kid)) return;
    const result = optional<ExplainResult>(f, 'result', (fields, key) => oneOf(fields, key, ['pass', 'again']));
    family.explanations.push({
      id, kid, node: text(f, 'node'), way: oneOf(f, 'way', ['talk', 'text']), text: text(f, 'text'), at: num(f, 'at'),
      review: result === null ? null : { result, ...(result === 'pass' && f['fluent'] === true && { fluent: true as const }), checks: readChecks(f), at: num(f, 'reviewedAt') },
    });
  });
  read('placement', (id, kid, f) => {
    if (!known.has(kid)) return;
    family.placements.push({
      id, kid, subject: f['subject'] === undefined ? 'math' : oneOf(f, 'subject', SUBJECTS.map((one) => one.id)),
      book: { grade: num(f, 'grade'), term: num(f, 'term') === 1 ? 1 : 2 }, at: num(f, 'at'), limit: num(f, 'limit'),
      answers: list(f, 'answers', readAnswer), doneAt: optional(f, 'doneAt', num), appliedAt: optional(f, 'appliedAt', num),
    });
  });
  read('prep', (id, kid, f) => {
    if (!known.has(kid)) return;
    family.preps.push({ id, kid, node: text(f, 'node'), at: num(f, 'at'), doneAt: optional(f, 'doneAt', num), doubt: text(f, 'doubt') });
  });
  read('route', (id, kid, f) => {
    if (!known.has(kid)) return;
    family.routes.push({ id, kid, subject: oneOf(f, 'subject', SUBJECTS.map((one) => one.id)), day: text(f, 'day'), steps: list(f, 'steps', readStep), later: strings(f, 'later') });
  });
  read('node', (id, _, f) => family.patches.push(readPatch(id, f)));
  read('question', (id, _, f) => {
    const hint = optional(f, 'hint', text);
    const vars = optional(f, 'vars', text);
    family.questions.push({
      id, node: text(f, 'node'), prompt: text(f, 'prompt'), answer: text(f, 'answer'), wrong: strings(f, 'wrong'), order: num(f, 'order'),
      ...(hint && { hint }), ...(vars && { vars }), ...(f['fill'] === true && { fill: true }),
    });
  });
  read('template', (id, _, f) =>
    family.templates.push({
      id, name: text(f, 'name'), order: num(f, 'order'), body: readTemplateBody(f), card: { summary: text(f, 'summary'), keyPoints: strings(f, 'keyPoints') },
    }));
  family.templates.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  read('link', (id, _, f) =>
    family.links.push({ id, from: text(f, 'from'), to: text(f, 'to'), kind: oneOf(f, 'kind', ['similar', 'uses', 'other']), text: text(f, 'text') }));
  read('note', (id, _, f) => family.notes.push({ id, node: text(f, 'node'), text: text(f, 'text'), at: num(f, 'at') }));
  read('rule', (id, _, f) => {
    if (id === 'quizCount') family.rules.quizCount = num(f, 'value');
    if (id === 'pass') family.rules.pass = oneOf(f, 'value', ['all', 'one']);
    if (id === 'pace') family.rules.pace = oneOf(f, 'value', ['fast', 'std', 'slow']);
  });
  read('lock', (_, __, f) => (family.lock = { salt: text(f, 'salt'), hash: text(f, 'hash') }));
  const byTime = (a: { at: number; id: string }, b: { at: number; id: string }) => a.at - b.at || (a.id < b.id ? -1 : 1);
  for (const list of [family.tasks, family.mistakes, family.explanations, family.placements, family.preps, family.notes]) list.sort(byTime);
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

/** 一个孩子从 since 起做错的题，各种错因有几道；补对了的也算。none 是没标的 */
export function causeCounts(mistakes: readonly Mistake[], kid: string, since: number): Record<MistakeCause | 'none', number> {
  const counts = { lost: 0, slip: 0, misread: 0, none: 0 };
  for (const one of mistakes) if (one.kid === kid && one.at >= since) counts[one.cause ?? 'none'] += 1;
  return counts;
}
