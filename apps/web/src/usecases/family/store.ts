import {
  buildGraph, createKidView, foldProgress, readFamily, settle, withVaried,
  type ActionContext, type Change, type Family, type Graph, type GivenQuestion, type Kid, type KidView, type LocalRecord, type NodeDoc, type VariedQuestion,
} from '@kg/core';
import nodes from '@kg/content/nodes.json';
import more from '@kg/content/more.json';
import questions from '@kg/content/questions.json';
import varied from '@kg/content/varied.json';
import { getMeta, loadRecords, onOtherWindowChange, putRecords, setMeta, writeChanges } from '../../data/family/db.ts';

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
/** 自带的知识点，练习题放在里面：能换数的每次换数，换数没有意义的多备了一些轮着出 */
export const PRESET = (nodes as NodeDoc[]).map((node): NodeDoc => ({
  ...node, given: [...withVaried(givenOf(questions, node.id), varied as Record<string, VariedQuestion>), ...givenOf(more, node.id)],
}));
let graph = buildGraph(PRESET, []);

const keyOf = ({ type, id }: { type: string; id: string }) => `${type}/${id}`;

function publish(next: FamilyState): void {
  state = next;
  views.clear();
  listeners.forEach((listener) => listener());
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
      for (const record of await writeChanges(changes, { at: now, device })) records.set(keyOf(record), record);
      refresh(changes);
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
  });

const views = new Map<string, { minute: number; view: KidView }>();

/** 某个孩子的星图。同一分钟内、数据没变时用算好的 */
export function kidView(kid: Kid): KidView {
  if (state.status !== 'ready') throw new Error('数据还没有准备好');
  const now = Date.now();
  const minute = Math.floor(now / 60_000);
  const cached = views.get(kid.id);
  if (cached?.minute === minute) return cached.view;
  const { family } = state;
  const view = createKidView({
    graph,
    grade: kid.grade,
    progress: foldProgress(family.events.filter((event) => event.kid === kid.id)),
    mistakes: family.mistakes
      .filter((mistake) => mistake.kid === kid.id && mistake.fixedAt === null)
      .map(({ node, root, cause }) => ({ node, careless: cause === 'slip' || cause === 'misread', ...(root !== null && { root }) })),
    pace: family.rules.pace,
    now,
  });
  views.set(kid.id, { minute, view });
  return view;
}
