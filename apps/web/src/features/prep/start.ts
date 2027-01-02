import type { Kid, Prep } from '@kg/core';
import type { Dispatch } from '../app/state.ts';

export const startPrep = (dispatch: Dispatch, kid: Kid, { node }: Prep): void => dispatch({ type: 'openOverlay', overlay: { type: 'prep', kid: kid.id, node } });

/** 预习到哪了，孩子和家长看到的一样 */
export const prepNote = ({ doneAt, doubt }: Prep): string => (doneAt === null ? '还没预习' : doubt === '' ? '预习好了，都看懂了' : `没看懂：${doubt}`);
