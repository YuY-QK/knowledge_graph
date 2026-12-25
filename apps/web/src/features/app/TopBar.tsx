import { SUBJECTS, isSubject, type Kid, type Subject } from '@kg/core';
import { Icon, Mark } from '../../ui/index.ts';
import { Logo } from './Logo.tsx';

interface Props {
  kids: Kid[];
  /** 正在用的孩子；家长模式时是 null */
  current: string | null;
  /** 几个讲解等家长评价 */
  waiting: number;
  subject: Subject;
  onSubject: (subject: Subject) => void;
  onPick: (kid: string) => void;
  onParent: () => void;
}

/** 顶栏：应用名、学科和使用者切换 */
export function TopBar({ kids, current, waiting, subject, onSubject, onPick, onParent }: Props) {
  return (
    <header class="topbar">
      <div class="brand">
        <h1>
          <Logo />
        </h1>
        <label class="subject">
          <span class="sr">学科</span>
          <select value={subject} onChange={(event) => isSubject(event.currentTarget.value) && onSubject(event.currentTarget.value)}>
            {SUBJECTS.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <nav class="who" aria-label="使用者">
        {kids.map((kid) => (
          <button type="button" key={kid.id} aria-pressed={kid.id === current} onClick={() => onPick(kid.id)}>
            <i aria-hidden="true">{[...kid.name][0]}</i>
            {kid.name}
          </button>
        ))}
        <button type="button" aria-pressed={current === null} onClick={onParent}>
          <i aria-hidden="true">
            <Icon name="lock" />
          </i>
          家长
          {waiting > 0 && (
            <>
              <Mark tone="explain">{waiting}</Mark>
              <span class="sr">，{waiting} 个讲解等你评价</span>
            </>
          )}
        </button>
      </nav>
    </header>
  );
}
