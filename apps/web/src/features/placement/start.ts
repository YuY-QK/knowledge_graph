import type { Graph, Kid, Placement } from '@kg/core';
import { nextQuestion } from '../../usecases/family/placement.ts';
import { speak } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { autoRead } from '../quiz/start.ts';

/** 只能在点按的事件处理里调用：iPad 要求第一次朗读就发生在点按里 */
export function startPlacementQuiz(dispatch: Dispatch, kid: Kid, graph: Graph, placement: Placement): void {
  const first = nextQuestion(graph, placement);
  if (first && autoRead(kid)) speak(first.question.prompt);
  dispatch({ type: 'openOverlay', overlay: { type: 'placementQuiz', kid: kid.id, placement: placement.id, first } });
}
