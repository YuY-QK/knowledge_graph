import { boxCount, type Piece } from '@kg/templates';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon.tsx';
import { Notice } from './Notice.tsx';
import { RichText } from './RichText.tsx';

interface Props {
  /** 正确答案拆开后的样子，数的地方留空 */
  pieces: readonly Piece[];
  /** 要不要小数点、负号这两个键 */
  dot: boolean;
  minus: boolean;
  /** 答完了：对还是错；没答是 null。答完就不能再改 */
  result: boolean | null;
  /** 填好了。还要改一改时返回一句话，不算答完 */
  onFill: (typed: string[]) => string | null;
}

interface Filling {
  /** 每一格填了什么 */
  typed: string[];
  /** 正在填第几格 */
  active: number;
  /** 还要改一改时说的话 */
  tip: string | null;
}

/** 一格最多填几个字 */
const LONGEST = 12;
const filled = (text: string) => /\d/.test(text);

/** 孩子自己填答案：空格和数字键盘。不用系统键盘，免得把题目挡住 */
export function FillIn({ pieces, dot, minus, result, onFill }: Props) {
  const [shown, setShown] = useState<Filling>(() => ({ typed: Array<string>(boxCount(pieces)).fill(''), active: 0, tip: null }));
  // 打字很快时，下一个字来得比页面刷新早，所以每次都从这里取最新的
  const live = useRef(shown);
  const change = (part: Partial<Filling>) => {
    live.current = { ...live.current, ...part };
    setShown(live.current);
  };
  const done = result !== null;

  const write = (text: string) => {
    const { typed, active } = live.current;
    change({ typed: typed.map((old, at) => (at === active ? text : old)), tip: null });
  };
  const press = (key: string) => {
    const { typed, active } = live.current;
    const now = typed[active]!;
    if (key === '←') {
      if (now === '' && active > 0) change({ active: active - 1 });
      else write(now.slice(0, -1));
    } else if (key === '−') write(now.startsWith('−') ? now.slice(1) : `−${now}`);
    else if (now.length < LONGEST && !(key === '.' && now.includes('.'))) write((now === '0' && key !== '.' ? '' : now) + key);
  };
  const submit = () => {
    const { typed, active } = live.current;
    const empty = typed.findIndex((text) => !filled(text));
    if (empty < 0) change({ tip: onFill(typed) });
    else if (filled(typed[active]!)) change({ active: empty });
  };

  // 接了键盘的 iPad 和电脑，直接打字也行。题目一显示就能打
  useLayoutEffect(() => {
    if (done) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key === '-' ? '−' : event.key === 'Backspace' ? '←' : event.key;
      if (key === 'Enter') {
        if (event.target instanceof HTMLButtonElement && !event.target.closest('.blanks')) return;
        submit();
      } else if (/^\d$/.test(key) || key === '←' || (key === '.' && dot) || (key === '−' && minus)) press(key);
      else return;
      event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const { typed, active, tip } = shown;
  // 分子和分母只填整数
  const fractions = pieces.every((piece) => 'text' in piece || piece.fraction);
  const full = typed.every(filled);
  const ready = full || filled(typed[active]!);
  let index = 0;
  const box = (name: string) => {
    const at = index++;
    const label = typed.length > 1 && !name ? `第 ${at + 1} 格` : name || '答案';
    return (
      <button type="button" key={at} class={!done && at === active ? 'on' : ''} disabled={done} aria-label={`${label}：${typed[at] || '还没填'}`} onClick={() => change({ active: at })}>
        {typed[at]}
      </button>
    );
  };
  const key = (text: string, label = text) => (
    <button type="button" key={text} aria-label={label} onClick={() => press(text)}>
      {text === '←' ? <Icon name="erase" /> : text}
    </button>
  );
  return (
    <div class="fill">
      <div class={`blanks${done ? (result ? ' right' : ' wrong') : ''}`} role="group" aria-label="把答案填在空格里">
        {pieces.map((piece, i) =>
          'text' in piece ? (
            <RichText key={i} text={piece.text} />
          ) : piece.fraction ? (
            <span class="over" key={i}>
              {box('分子')}
              {box('分母')}
            </span>
          ) : (
            box('')
          ),
        )}
        {done && <i>{result ? '✓ 对了' : '✗ 你填的'}</i>}
      </div>
      {tip && <Notice>{tip}</Notice>}
      {!done && (
        <div class="keys">
          <div class="pad">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => key(digit))}
            {dot && !fractions ? key('.', '小数点') : <span />}
            {key('0')}
            {minus ? key('−', '负号') : <span />}
          </div>
          <div class="pad side">
            {key('←', '删掉一个字')}
            <button type="button" class="ok" disabled={!ready} onClick={submit}>
              {ready && !full ? '下一格' : '填好了'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
