import { RichText } from './RichText.tsx';

interface Props {
  options: { value: string; correct: boolean }[];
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
export function Choices({ options, picked, onPick, quiet = false }: Props) {
  const long = options.some((option) => option.value.replace(/[{}]/g, '').length > LONG);
  return (
    <div class={long ? 'choices long' : 'choices'} role="group" aria-label="选项">
      {options.map((option, i) => {
        const shown = quiet || picked === null ? null : mark(option.correct, picked === i);
        const tone = shown === null ? '' : option.correct ? ' right' : ' wrong';
        return (
          <button type="button" key={`${i}-${option.value}`} class={`choice${tone}`} disabled={!quiet && picked !== null} {...(quiet && { 'aria-pressed': picked === i })} onClick={() => onPick(i)}>
            <RichText text={option.value} />
            {shown && <i>{shown}</i>}
          </button>
        );
      })}
    </div>
  );
}
