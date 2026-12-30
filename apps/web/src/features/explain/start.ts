import { subjectOf, type GraphNode, type Kid } from '@kg/core';
import { keywordsOf } from '../../usecases/content/terms.ts';
import { speak } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { autoRead } from '../quiz/start.ts';

/** 请孩子讲什么 */
export const explainPrompt = (kid: Kid, node: GraphNode): string =>
  kid.grade <= 2 ? `当一回小老师，讲讲「${node.title}」。` : `假装你是小老师，给没学过的同学讲讲「${node.title}」。`;

/** 讲的时候可以说的几件事；不列要点，不然就是照着念了，只给几个关键词 */
const IDEAS = ['它是怎么回事？', '举一个例子', '哪里容易弄错？'];
export const explainIdeas = (node: GraphNode): string[] =>
  subjectOf(node) === 'english' ? [node.words?.length ? '这些词怎么读，是什么意思？' : '什么时候这样说？', '用英语说几句，说完讲讲意思', '哪里容易弄错？'] : node.recite ? ['写的是什么？', '每一句是什么意思？', '作者想说什么？'] : node.phrases ? ['挑两个词，说说意思', '用它们各说一句话', '哪些词意思相近，哪些相反？'] : node.chars ? ['挑两个字，说说怎么记', '哪些字长得像，怎么分？', '哪一笔容易写错？'] : IDEAS;

export const explainAloud = (kid: Kid, node: GraphNode): string => {
  const words = keywordsOf(node);
  return [explainPrompt(kid, node), '可以说说', ...explainIdeas(node), ...(words.length > 0 ? [`试着用上这几个词：${words.join('，')}`] : [])].join('。');
};

/** 只能在点按的事件处理里调用：iPad 要求第一次朗读发生在点按里 */
export function startExplain(dispatch: Dispatch, kid: Kid, node: GraphNode): void {
  if (autoRead(kid)) speak(explainAloud(kid, node));
  dispatch({ type: 'openOverlay', overlay: { type: 'explain', kid: kid.id, node: node.id } });
}
