import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon.tsx';

interface Props {
  /** 要填的字母写成 _，别的照样显示，如 l_v_ly */
  mask: string;
  /** 第一个字母要大写，如 Monday：和手机上的键盘一样自动变大写 */
  capital?: boolean;
  /** 答完了：对还是错；没答是 null。答完就不能再改 */
  result: boolean | null;
  /** 拼好的整个词 */
  onFill: (word: string) => void;
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** 拼单词：一格一个字母，下面是字母键盘。不用系统键盘，免得它自动改正，也免得挡住题目 */
export function SpellIn({ mask, capital = false, result, onFill }: Props) {
  const chars = [...mask];
  const slots = chars.flatMap((char, at) => (char === '_' ? [at] : []));
  const [shown, setShown] = useState({ typed: slots.map(() => ''), active: 0 });
  // 打字很快时，下一个字来得比页面刷新早，所以每次都从这里取最新的
  const live = useRef(shown);
  const change = (typed: string[], active: number) => {
    live.current = { typed, active: Math.max(0, Math.min(active, slots.length - 1)) };
    setShown(live.current);
  };
  const done = result !== null;
  const whole = (typed: readonly string[]) => {
    let at = 0;
    return chars.map((char) => (char === '_' ? typed[at++] : char)).join('');
  };

  const press = (letter: string) => {
    const { typed, active } = live.current;
    const next = typed.with(active, capital && slots[active] === 0 ? letter.toUpperCase() : letter);
    // 跳到后面第一个空格；后面都填了就找前面的
    const empty = next.findIndex((one, at) => at > active && !one);
    change(next, empty >= 0 ? empty : next.includes('') ? next.indexOf('') : active);
  };
  const erase = () => {
    const { typed, active } = live.current;
    if (typed[active]) change(typed.with(active, ''), active);
    else if (active > 0) change(typed.with(active - 1, ''), active - 1);
  };
  const submit = () => {
    const { typed } = live.current;
    if (!typed.includes('')) onFill(whole(typed));
  };

  // 接了键盘的 iPad 和电脑，直接打字也行
  useLayoutEffect(() => {
    if (done) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Enter') {
        if (event.target instanceof HTMLButtonElement && !event.target.closest('.letters')) return;
        submit();
      } else if (event.key === 'Backspace') erase();
      else if (/^[a-z]$/i.test(event.key)) press(event.key.toLowerCase());
      else return;
      event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const { typed, active } = shown;
  return (
    <div class="spell">
      <div class={`letters${done ? (result ? ' right' : ' wrong') : ''}`} role="group" aria-label="把字母填在格子里" style={`--count: ${chars.length}`}>
        {chars.map((char, i) => {
          if (char !== '_') return <span key={i}>{char}</span>;
          const at = slots.indexOf(i);
          return (
            <button type="button" key={i} class={!done && at === active ? 'on' : ''} disabled={done} aria-label={`第 ${i + 1} 个字母：${typed[at] || '还没填'}`} onClick={() => change(live.current.typed, at)}>
              {typed[at]}
            </button>
          );
        })}
      </div>
      {done ? (
        <p class="spell-mark">{result ? '✓ 对了' : '✗ 你拼的'}</p>
      ) : (
        <div class="alphabet">
          {ROWS.map((row, i) => (
            <div key={row}>
              {[...row].map((letter) => (
                <button type="button" key={letter} onClick={() => press(letter)}>
                  {letter}
                </button>
              ))}
              {i === 2 && (
                <button type="button" class="erase" aria-label="删掉一个字母" onClick={erase}>
                  <Icon name="erase" />
                </button>
              )}
            </div>
          ))}
          <button type="button" class="ok" disabled={typed.includes('')} onClick={submit}>
            拼好了
          </button>
        </div>
      )}
    </div>
  );
}
