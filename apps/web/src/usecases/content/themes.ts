import { layoutStarMap, relatedTo, subjectOf, type Family, type Graph, type RelatedKind, type SpotsDoc, type StarMapLayout, type Subject, type ThemesDoc } from '@kg/core';
import spots from '@kg/content/star-map.json' with { type: 'json' };
import themes from '@kg/content/themes.json' with { type: 'json' };

const THEMES = themes as unknown as Record<Subject, ThemesDoc>;
const SPOTS = spots as unknown as Record<Subject, SpotsDoc>;

/** 图谱换了才重新排一次 */
let last: { graph: Graph; layout: StarMapLayout } | null = null;

/** 一科的星图；graph 是只留了一个学科的 */
export function starMapOf(graph: Graph): StarMapLayout {
  if (last?.graph !== graph) {
    const [first] = graph.nodes;
    const subject = first ? subjectOf(first) : 'math';
    last = { graph, layout: layoutStarMap(graph, THEMES[subject], SPOTS[subject]) };
  }
  return last.layout;
}

/** 和一颗星有关系的，和是什么关系 */
export const relatedStars = (graph: Graph, family: Family, id: string): Map<string, RelatedKind> => relatedTo(graph, starMapOf(graph).kin, family.links, id);
