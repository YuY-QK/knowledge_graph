import { useEffect, useRef, useState } from 'preact/hooks';
import { SUBJECTS, type Subject } from '@kg/core';
import { Icon, type IconName } from '../../ui/index.ts';

const LOOK: Record<Subject, { icon: IconName; book: string }> = {
  math: { icon: 'math', book: '人教版' },
  science: { icon: 'flask', book: '教科版' },
  english: { icon: 'letters', book: '人教版' },
  chinese: { icon: 'brush', book: '人教版' },
};

interface Props {
  subject: Subject;
  onSubject: (subject: Subject) => void;
}

/** 顶栏上换学科：点开一张小卡片，选中的打勾。点外面或按 Esc 收起 */
export function SubjectMenu({ subject, onSubject }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const name = SUBJECTS.find(({ id }) => id === subject)?.name ?? '';

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const pick = (next: Subject) => {
    setOpen(false);
    toggle.current?.focus();
    if (next !== subject) onSubject(next);
  };

  return (
    <div class="subject" ref={box}>
      <button
        type="button"
        ref={toggle}
        class="subject-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`学科：${name}`}
        onClick={() => setOpen(!open)}
      >
        <span class="subject-badge" data-subject={subject}>
          <Icon name={LOOK[subject].icon} />
        </span>
        {name}
        <span class="subject-arrow">
          <Icon name="down" />
        </span>
      </button>
      {open && (
        <div class="subject-menu" role="menu" aria-label="换学科">
          {SUBJECTS.map(({ id, name: label }) => (
            <button type="button" key={id} role="menuitemradio" aria-checked={id === subject} onClick={() => pick(id)}>
              <span class="subject-badge" data-subject={id}>
                <Icon name={LOOK[id].icon} />
              </span>
              <span class="subject-name">
                {label}
                <small>{LOOK[id].book}</small>
              </span>
              {id === subject && <Icon name="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
