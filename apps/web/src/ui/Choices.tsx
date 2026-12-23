import type { ComponentChildren } from 'preact';
import { RichText } from './RichText.tsx';

interface Props {
  options: { value: string; correct: boolean; figure?: string }[];
  /** 选项是图时怎么画。文字不显示，不然不用看图就知道答案 */
  draw?: (figure: string, index: number) => ComponentChildren;
  /** 选了第几个；没选是 null。选了以后都不能再点 */
  picked: number | null;
  onPick: (index: number) => void;
  /** 不说对错，选了还能改；摸底时用 */
  quiet?: boolean;
}

/** 超过这么多字算长答案，排成一列 */
const LONG = 6;

function mark(correct: boolean, chosen: boolean) {
  if (correct) return chosen ? '✓ 对了' : '✓ 正确答案';
  return chosen ? '✗ 你选的' : null;
}

/** 做题选项。对错同时用颜色、对勾叉号和文字 */
export function Choices({ options, picked, onPick, draw, quiet = false }: Props) {
  const pictures = draw !== undefined && options.every((option) => option.figure !== undefined);
  const long = !pictures && options.some((option) => option.value.replace(/[{}]/g, '').length > LONG);
  return (
    <div class={long ? 'choices long' : pictures ? 'choices pictures' : 'choices'} role="group" aria-label="选项">
      {options.map((option, i) => {
        const shown = quiet || picked === null ? null : mark(option.correct, picked === i);
        const tone = shown === null ? '' : option.correct ? ' right' : ' wrong';
        return (
          <button type="button" key={`${i}-${option.value}`} class={`choice${tone}`} disabled={!quiet && picked !== null} {...(quiet && { 'aria-pressed': picked === i })} onClick={() => onPick(i)}>
            {pictures ? draw(option.figure!, i) : <RichText text={option.value} />}
            {pictures && shown && <RichText text={option.value} />}
            {shown && <i>{shown}</i>}
          </button>
        );
      })}
    </div>
  );
}
