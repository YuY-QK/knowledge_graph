// 知识点联想：除了先后关系，还有哪些知识点和它有关。只从内容和家长的连线算出来，不另外存
import { bookOrder, type Graph, type GraphNode } from './graph.ts';
import type { Link } from './family.ts';

/** 一个主题，和名字里带哪些词就算它的 */
export interface ThemeWords {
  name: string;
  words: readonly string[];
}
/** 主题分成几大块，如“图形” */
export interface ThemeArea {
  area: string;
  themes: readonly ThemeWords[];
}

export interface Theme {
  name: string;
  area: string;
  /** 按学的先后 */
  nodes: string[];
}

export interface Themes {
  /** 有知识点的主题，按词表里的先后 */
  all: Theme[];
  /** 一个知识点在哪几个主题里，小的（说得更准的）在前 */
  of(id: string): Theme[];
}

/** 名字里有哪些主题。先认长的词，认过的字不再认：“百分数”里的“分数”不算分数 */
function finder(areas: readonly ThemeArea[]): (text: string) => Set<string> {
  const owners = new Map<string, string[]>();
  for (const { themes } of areas) for (const { name, words } of themes) for (const word of words) owners.set(word, [...(owners.get(word) ?? []), name]);
  const words = [...owners.keys()].sort((a, b) => b.length - a.length);
  return (text) => {
    const found = new Set<string>();
    let rest = text;
    for (const word of words) {
      if (!rest.includes(word)) continue;
      owners.get(word)!.forEach((name) => found.add(name));
      rest = rest.split(word).join('|');
    }
    return found;
  };
}

/** 把一科的知识点按名字归到主题里；名字看不出来的看单元名。家长自己加的也一样归 */
export function sortThemes(graph: Graph, areas: readonly ThemeArea[]): Themes {
  const find = finder(areas);
  const all: Theme[] = areas.flatMap(({ area, themes }) => themes.map(({ name }) => ({ name, area, nodes: [] })));
  const byName = new Map(all.map((theme) => [theme.name, theme]));
  const names = new Map<string, Theme[]>();
  for (const node of graph.nodes) {
    const own = find(node.title);
    const found = [...(own.size > 0 ? own : find(node.book.unit ?? ''))].map((name) => byName.get(name)!);
    found.forEach((theme) => theme.nodes.push(node.id));
    names.set(node.id, found);
  }
  for (const found of names.values()) found.sort((a, b) => a.nodes.length - b.nodes.length);
  return { all: all.filter(({ nodes }) => nodes.length > 0), of: (id) => names.get(id) ?? [] };
}

/**
 * before 要先会的，after 学会它可以学的，mixed 容易弄混的，linked 家长连的，theme 同一个主题的，unit 同一单元的
 */
export type RelatedKind = 'before' | 'after' | 'mixed' | 'linked' | 'theme' | 'unit';

export interface RelatedGroup {
  kind: RelatedKind;
  /** 主题的名字，只有 theme 有 */
  theme?: string;
  nodes: string[];
  /** 没列出来的还有几个 */
  more: number;
}

/** 一个主题最多带出几个；全部的到主题里看 */
const PER_THEME = 6;
/** 最多几个主题 */
const MAX_THEMES = 3;

/** 和一个知识点有关系的，分好组。一个知识点只在最前面的那组里出现一次 */
export function relatedTo(graph: Graph, themes: Themes, links: readonly Link[], id: string): RelatedGroup[] {
  const node = graph.byId.get(id);
  if (!node || node.hidden) return [];
  const used = new Set([id]);
  const groups: RelatedGroup[] = [];
  const add = (kind: RelatedKind, ids: readonly string[], theme?: string, limit = Infinity) => {
    const fresh = [...new Set(ids)].filter((one) => !used.has(one) && graph.byId.get(one)?.hidden === false);
    if (fresh.length === 0) return;
    const nodes = fresh.slice(0, limit);
    nodes.forEach((one) => used.add(one));
    groups.push({ kind, nodes, more: fresh.length - nodes.length, ...(theme !== undefined && { theme }) });
  };
  const linked = (similar: boolean) =>
    links.flatMap(({ from, to, kind }) => ((kind === 'similar') !== similar ? [] : from === id ? [to] : to === id ? [from] : []));

  add('mixed', [...confused(node), ...graph.nodes.filter((other) => confused(other).includes(id)).map((other) => other.id), ...linked(true)]);
  add('linked', linked(false));
  add('before', node.requires);
  add('after', graph.nodes.filter((other) => other.requires.includes(id)).map((other) => other.id));

  const mine = themes.of(id);
  const place = new Map(graph.nodes.map((other, i) => [other.id, i]));
  const at = place.get(id)!;
  const shared = (other: string) => themes.of(other).filter((theme) => mine.includes(theme)).length;
  let count = 0;
  for (const theme of mine) {
    if (count === MAX_THEMES) break;
    // 同在几个主题里的更像；一样像的，挑学的时候离得近的。挑好后还按先后排
    const near = theme.nodes
      .filter((other) => !used.has(other))
      .sort((a, b) => shared(b) - shared(a) || Math.abs(place.get(a)! - at) - Math.abs(place.get(b)! - at));
    if (near.length === 0) continue;
    count += 1;
    const picked = near.slice(0, PER_THEME).sort((a, b) => place.get(a)! - place.get(b)!);
    add('theme', [...picked, ...near.slice(PER_THEME)], theme.name, PER_THEME);
  }
  if (node.book.unit) {
    const { book } = node;
    add('unit', graph.nodes.filter((other) => other.book.unit === book.unit && bookOrder(other.book) === bookOrder(book)).map((other) => other.id), undefined, PER_THEME);
  }
  return groups;
}

const confused = (node: GraphNode): string[] =>
  node.quizzes.flatMap(({ mistakes }) => Object.values(mistakes ?? {}).flatMap(({ confusedWith }) => (confusedWith ? [confusedWith] : [])));
