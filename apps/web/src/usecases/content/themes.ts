import { relatedTo, sortThemes, subjectOf, type Family, type Graph, type RelatedGroup, type Subject, type ThemeArea, type Themes } from '@kg/core';
import areas from '@kg/content/themes.json' with { type: 'json' };

const AREAS: Record<Subject, ThemeArea[]> = areas;

/** 图谱换了才重新归一次：一科有两三百个知识点 */
let last: { graph: Graph; themes: Themes } | null = null;

/** 一科的知识点按主题分好；graph 是只留了一个学科的 */
export function themesOf(graph: Graph): Themes {
  if (last?.graph !== graph) {
    const [first] = graph.nodes;
    last = { graph, themes: sortThemes(graph, AREAS[first ? subjectOf(first) : 'math']) };
  }
  return last.themes;
}

export const relatedNodes = (graph: Graph, family: Family, id: string): RelatedGroup[] => relatedTo(graph, themesOf(graph), family.links, id);
