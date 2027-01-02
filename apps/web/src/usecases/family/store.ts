import {
  buildGraph, createKidView, foldProgress, readFamily, settle, subjectFamily, subjectGraph, withVaried,
  type ActionContext, type Change, type Family, type Graph, type GivenQuestion, type Kid, type KidView, type LessonPart, type LocalRecord, type NodeDoc, type Subject,
  type VariedQuestion,
} from '@kg/core';
import nodes from '@kg/content/nodes.json';
import more from '@kg/content/more.json';
import questions from '@kg/content/questions.json';
import chineseNodes from '@kg/content/chinese/nodes.json';
import chineseQuestions from '@kg/content/chinese/questions.json';
import englishNodes from '@kg/content/english/nodes.json';
import englishQuestions from '@kg/content/english/questions.json';
import mathLessons from '@kg/content/lessons.json';
import scienceLessons from '@kg/content/science/lessons.json';
import scienceNodes from '@kg/content/science/nodes.json';
import scienceQuestions from '@kg/content/science/questions.json';
import varied from '@kg/content/varied.json';
import { hasQuiz } from './has-quiz.ts';
import { dropMeta, getMeta, loadRecords, onOtherWindowChange, putRecords, setMeta, writeChanges } from '../../data/family/db.ts';

export type FamilyState =
  | { status: 'loading' }
  | { status: 'ready'; family: Family; graph: Graph }
  /** 这台设备读不了本地库，比如无痕浏览 */
  | { status: 'failed' };

let state: FamilyState = { status: 'loading' };
let records = new Map<string, LocalRecord>();
let device = '';
const listeners = new Set<() => void>();
const givenOf = (all: unknown, node: string) => (all as Record<string, GivenQuestion[]>)[node] ?? [];
/** 自带的知识点，练习题放在里面。数学的能换数的每次换数，换数没有意义的多备了一些轮着出；科学的都是固定的选择题 */
export const PRESET = [
  ...(nodes as NodeDoc[]).map((node): NodeDoc => ({
    // 写好了知识讲解的，关键词也用写好的；要点本来就具体，不换
    ...node, ...(mathLessons as Record<string, { keywords: string[]; lesson: LessonPart[] }>)[node.id], given: [...withVaried(givenOf(questions, node.id), varied as Record<string, VariedQuestion>), ...givenOf(more, node.id)],
  })),
  ...(scienceNodes as NodeDoc[]).map((node): NodeDoc => ({
    // 写好了知识讲解的，要点和关键词也用写好的
    ...node, ...(scienceLessons as Record<string, { keyPoints: string[]; keywords: string[]; lesson: LessonPart[] }>)[node.id], given: givenOf(scienceQuestions, node.id),
  })),
  ...(chineseNodes as NodeDoc[]).map((node): NodeDoc => ({ ...node, given: givenOf(chineseQuestions, node.id) })),
  // 英语的讲解、单词、句子都写在知识点里；单词和句子的题自动出，写好的题另放
  ...(englishNodes as NodeDoc[]).map((node): NodeDoc => ({ ...node, given: givenOf(englishQuestions, node.id) })),
];
let graph = buildGraph(PRESET, []);

const keyOf = ({ type, id }: { type: string; id: string }) => `${type}/${id}`;

function publish(next: FamilyState): void {
  state = next;
  views.clear();
  scopes.clear();
  listeners.forEach((listener) => listener());
}

/** 每个孩子在这台设备上上次看的学科，没选过是数学。换到这个孩子时先看这一科 */
let subjects: Readonly<Record<string, Subject>> = {};

export const subjectFor = (kid: string): Subject => subjects[kid] ?? 'math';

/** 打开应用时用存着的，切换时用新的；存到这台设备上由调用的页面负责 */
export function setSubjects(next: Readonly<Record<string, Subject>>): void {
  subjects = next;
  views.clear();
  listeners.forEach((listener) => listener());
}

export const chooseSubject = (kid: string, subject: Subject): Readonly<Record<string, Subject>> => {
  setSubjects({ ...subjects, [kid]: subject });
  return subjects;
};

const scopes = new Map<Subject, { family: Family; graph: Graph }>();
let viewing: Subject = 'math';

/** 页面上正在看的学科：新建、录入、导入、导出都放在这个学科里 */
export const viewingSubject = (): Subject => viewing;

/** 页面每次画的时候告诉这里看的是哪个学科，返回这个学科的数据 */
export function viewSubject(subject: Subject): { family: Family; graph: Graph } {
  viewing = subject;
  return scoped(subject);
}

/**
 * 一个学科的数据：页面只看这些。存数据时（act）仍然用全部的，
 * 免得删孩子、清空这些只删了一个学科的。
 */
export function scoped(subject: Subject): { family: Family; graph: Graph } {
  if (state.status !== 'ready') throw new Error('数据还没有准备好');
  let found = scopes.get(subject);
  if (!found) {
    found = { family: subjectFamily(state.family, state.graph, subject), graph: subjectGraph(state.graph, subject) };
    scopes.set(subject, found);
  }
  return found;
}

/** 只有内容改了才重算图谱：做题、布置任务时星图不用重新排版 */
function refresh(changed: readonly { type: string }[] | 'all'): void {
  const family = readFamily(records.values());
  if (changed === 'all' || changed.some(({ type }) => ['node', 'question', 'template'].includes(type))) {
    graph = buildGraph(PRESET, family.patches, family.questions, family.templates);
  }
  publish({ status: 'ready', family: settle(family, graph), graph });
}

async function reload(): Promise<void> {
  records = new Map((await loadRecords()).map((record) => [keyOf(record), record]));
  refresh('all');
}

let starting: Promise<void> | undefined;

/** 应用启动时调用一次；读不出来时状态变成 failed，不抛错 */
export function startFamily(): Promise<void> {
  starting ??= (async () => {
    try {
      device = (await getMeta<string>('device')) ?? '';
      if (!device) {
        device = crypto.randomUUID();
        await setMeta('device', device);
      }
      await reload();
      onOtherWindowChange(() => void reload().catch(() => publish({ status: 'failed' })));
    } catch {
      publish({ status: 'failed' });
    }
  })();
  return starting;
}

export const familyState = (): FamilyState => state;

export function onFamilyChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 当地日期，如 2026-12-22 */
export function localDay(at: number): string {
  const date = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const isToday = (at: number): boolean => localDay(at) === localDay(Date.now());

let queue: Promise<unknown> = Promise.resolve();

/** 服务端的时间减去这台设备的。只用来算“谁改得晚”，学习记录的日期仍按设备上的 */
let clockGap = 0;
export const setClockGap = (gap: number): void => void (clockGap = gap);

/** 一个孩子写到一半的讲解，都放在这个名字下面 */
export const draftsOf = (kid: string): string => `draft/${kid}/`;

/** 孩子删掉了（这台删的，或者别的设备删了同步过来），没交的讲解也不留 */
async function forgetDrafts(changed: readonly LocalRecord[]): Promise<void> {
  for (const { type, id, deleted } of changed) if (type === 'kid' && deleted) await dropMeta(draftsOf(id)).catch(() => {});
}

const changeListeners = new Set<() => void>();
/** 这台设备上改了数据，同步用 */
export function onLocalChange(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

/**
 * 做一次操作：根据最新的数据算出改动，存成功后才更新界面。
 * 存失败会抛错，调用的页面要告诉用户“没有存成功”，不能当作成功。
 */
export function act<T extends Change[] | { changes: Change[] }>(
  decide: (ctx: ActionContext, family: Family, graph: Graph, records: Iterable<LocalRecord>) => T,
): Promise<T> {
  const run = async (): Promise<T> => {
    if (state.status !== 'ready') throw new Error('数据还没有准备好');
    const now = Date.now();
    const result = decide({ now, day: localDay(now), newId: () => crypto.randomUUID() }, state.family, state.graph, records.values());
    const changes = Array.isArray(result) ? result : result.changes;
    if (changes.length > 0) {
      const saved = await writeChanges(changes, { at: now + clockGap, device });
      for (const record of saved) records.set(keyOf(record), record);
      refresh(changes);
      await forgetDrafts(saved);
      changeListeners.forEach((listener) => listener());
    }
    return result;
  };
  return enqueue(run);
}

/** 一个接一个做，后一个看得到前一个的结果 */
function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const result = queue.then(run, run);
  queue = result.catch(() => {});
  return result;
}

/** 全部记录的原样，做备份用 */
export const allRecords = (): LocalRecord[] => [...records.values()];

/** 整条换掉记录，只用在从备份恢复：merge 拿到现在的记录，返回要写进去的 */
export const replaceRecords = (merge: (current: ReadonlyMap<string, LocalRecord>) => LocalRecord[]): Promise<void> =>
  enqueue(async () => {
    await putRecords(merge(records));
    await reload();
    changeListeners.forEach((listener) => listener());
  });

/** 存同步拿回来的内容。write 返回变了的记录，没存就返回 null */
export const takeSynced = (write: () => Promise<LocalRecord[] | null>): Promise<LocalRecord[] | null> =>
  enqueue(async () => {
    const changed = await write();
    if (changed && changed.length > 0) {
      for (const record of changed) records.set(keyOf(record), record);
      refresh(changed);
      await forgetDrafts(changed);
    }
    return changed;
  });

const views = new Map<string, { minute: number; view: KidView }>();

/** 某个孩子在一个学科里的星图，不写是页面上正在看的学科。同一分钟内、数据没变时用算好的 */
export function kidView(kid: Kid, subject: Subject = viewing): KidView {
  const now = Date.now();
  const minute = Math.floor(now / 60_000);
  const key = `${kid.id}/${subject}`;
  const cached = views.get(key);
  if (cached?.minute === minute) return cached.view;
  const { family, graph } = scoped(subject);
  const events = family.events.filter((event) => event.kid === kid.id);
  // 只有数学的“要先会”是真的每次都用到；别的科做对后面的，说明不了前面的没忘
  const uses = (id: string) => (subject === 'math' ? (graph.byId.get(id)?.requires ?? []) : []);
  const openAt = (time: number) =>
    family.mistakes
      .filter(({ kid: owner, at, fixedAt }) => owner === kid.id && at < time && (fixedAt === null || fixedAt >= time))
      .map(({ node, root, cause }) => ({ node, careless: cause === 'slip' || cause === 'misread', ...(root !== null && { root }) }));
  const start = new Date(now).setHours(0, 0, 0, 0);
  const view = createKidView({
    graph,
    grade: kid.grade,
    progress: foldProgress(events, uses),
    mistakes: openAt(Infinity),
    pace: family.rules.pace,
    now,
    morning: { progress: foldProgress(events.filter(({ at }) => at < start), uses), mistakes: openAt(start), end: new Date(start).setDate(new Date(start).getDate() + 1) },
    usable: (id) => hasQuiz(graph.byId.get(id)!),
  });
  views.set(key, { minute, view });
  return view;
}
