// 错题打印：把一个孩子的错题按知识点整理好，配上重做、要点、例题和练习
import type { Family, Graph, GraphNode, KidView, Mistake, MistakeCause, MistakeQuestion, Question } from '@kg/core';
import { createQuiz, hasQuiz, plain, splitWrong } from './quiz.ts';

const DAY = 86_400_000;

/** 印哪些错题 */
export interface PrintScope {
  /** 最近多少天的；null 是全部 */
  days: number | null;
  /** 已经订正过的也算 */
  fixed: boolean;
}

/** 一道原题。同一道题错过几次，合成一条 */
export interface PrintMistake {
  id: string;
  /** 题目；家长只选了知识点、没写题目时是空的 */
  prompt: string;
  /** 题目的图和选项；认不出来时没有 */
  asked: MistakeQuestion | null;
  /** 题目本来有图，但是找不回来了 */
  lostFigure: boolean;
  /** 每次写错的答案，新的在前；家长记的没有 */
  mine: string[];
  /** 正确答案；家长记的没有 */
  answer: string | null;
  cause: MistakeCause | null;
  source: Mistake['source'];
  /** 最近一次做错 */
  at: number;
  times: number;
}

export interface PrintGroup {
  node: GraphNode;
  mistakes: PrintMistake[];
  /** 可能是这里没学牢，最多两个 */
  roots: string[];
}

const FIGURE = /（题里有图）$/;
const squeeze = (text: string) => plain(text).replace(/\s+/g, '');

/** 以前的错题只存了文字：固定的题，在这个知识点的题目里按原文找回它的图和选项 */
function findAsked(node: GraphNode, question: string, answer: string): MistakeQuestion | null {
  const key = squeeze(question.replace(FIGURE, ''));
  const found = [...node.given, ...node.questions].find((one) => !one.vars && squeeze(one.prompt) === key && squeeze(one.answer) === squeeze(answer));
  if (!found) return null;
  const values = [found.answer, ...found.wrong];
  // 编号的先后和做题时不一样也没关系；按文字排，免得第一个总是答案
  const options = values.map((value, i) => ({ value, ...(found.figures?.[i] && { figure: found.figures[i]! }) })).sort((a, b) => (a.value < b.value ? -1 : 1));
  return {
    prompt: found.prompt,
    ...(found.figure && { figure: found.figure }),
    ...(found.wrong.length > 0 && !found.fill && { options }),
  };
}

function readMistakes(node: GraphNode, mistakes: readonly Mistake[]): PrintMistake[] {
  const all = new Map<string, PrintMistake>();
  for (const { id, text, asked: stored, cause, source, at } of mistakes) {
    const parts = splitWrong(text);
    const asked = stored ?? (parts && findAsked(node, parts.question, parts.answer));
    const written = asked?.prompt ?? (parts ? parts.question.replace(FIGURE, '') : text);
    // 听音选词：读的就是答案，不能印在题目里
    const prompt = parts ? written.replace(`（读的是 ${parts.answer}）`, '（请家长照答案读一遍）') : written;
    // 没写题目的，每条都单独留一个位置
    const key = prompt === '' ? id : JSON.stringify([squeeze(prompt), parts?.answer ?? null, asked?.visual ?? asked?.figure ?? null]);
    const known = all.get(key);
    if (known) {
      known.times += 1;
      known.cause ??= cause;
      if (parts && !known.mine.includes(parts.mine)) known.mine.push(parts.mine);
      continue;
    }
    all.set(key, {
      id, prompt, asked, cause, source, at, times: 1,
      lostFigure: asked === null && parts !== null && FIGURE.test(parts.question),
      mine: parts ? [parts.mine] : [],
      answer: parts?.answer ?? null,
    });
  }
  return [...all.values()];
}

/** 有错题的知识点，最近错的在前 */
export function mistakeGroups(kid: string, family: Family, graph: Graph, view: Pick<KidView, 'roots'>, { days, fixed }: PrintScope, now: number): PrintGroup[] {
  const groups = new Map<string, Mistake[]>();
  const wanted = family.mistakes
    .filter((one) => one.kid === kid && graph.byId.get(one.node)?.hidden === false && (fixed || one.fixedAt === null) && (days === null || one.at >= now - days * DAY))
    .sort((a, b) => b.at - a.at);
  for (const one of wanted) groups.set(one.node, [...(groups.get(one.node) ?? []), one]);
  return [...groups].map(([id, list]) => {
    const node = graph.byId.get(id)!;
    return { node, mistakes: readMistakes(node, list), roots: view.roots(id).slice(0, 2).map((root) => graph.byId.get(root.id)!.title) };
  });
}

/** 配几道练习：不和印出来的原题、例题重复。能出的不够就有几道出几道 */
export function printPractice({ node, mistakes }: PrintGroup, count: number): Question[] {
  if (count === 0 || !hasQuiz(node)) return [];
  // 题目里有数的，文字一样就是同一道，不管这次配不配图；没有数的（“涂色部分是几分之几”），图不同才是两道
  const keyOf = (prompt: string, drawn: unknown) => squeeze(prompt) + (/\d/.test(prompt) ? '' : JSON.stringify(drawn ?? null));
  const seen = new Set([
    ...mistakes.map(({ prompt, asked }) => keyOf(prompt, asked?.visual ?? asked?.figure)),
    keyOf(node.example.split('\n答案：')[0]!, node.exampleFigure),
  ]);
  // 一次多出一些再挑：固定的题少的知识点，也会再出几遍
  const picked: Question[] = [];
  for (let tries = 0; tries < 4 && picked.length < count; tries++) {
    for (const question of createQuiz(node, count + 4).questions) {
      // 要听的题，纸上没法做
      if (question.say !== undefined && !question.prompt.includes(question.say) && question.letters === undefined && question.write === undefined) continue;
      const key = keyOf(question.prompt, question.visual ?? question.figure);
      if (picked.length === count || seen.has(key)) continue;
      seen.add(key);
      picked.push(question);
    }
  }
  return picked;
}
