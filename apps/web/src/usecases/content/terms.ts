import { subjectOf, tellingKeywords, type GraphNode, type Subject } from '@kg/core';
import terms from '@kg/content/terms.json' with { type: 'json' };

const TERMS: Record<Subject, string[]> = terms;

/** 讲一讲之前给孩子的关键词：家长写的，或者从说明里认出来的 */
export const keywordsOf = (node: Pick<GraphNode, 'title' | 'subject' | 'summary' | 'lesson' | 'example' | 'keyPoints' | 'keywords'>): string[] =>
  tellingKeywords(node, TERMS[subjectOf(node)]);
