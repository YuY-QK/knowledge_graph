import { Notice } from '../../ui/index.ts';
import { amountText, type Amount } from '../../usecases/content/undo.ts';

/** 撤销录入以后的说明 */
export function Undone({ kept }: { kept: Amount }) {
  const left = amountText(kept);
  return <Notice tone="good">{left ? `已经撤销。后来改过、用过的 ${left}留着没动。` : '已经撤销，和录入前一样了。'}</Notice>;
}
