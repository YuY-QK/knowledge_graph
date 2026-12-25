import type { ComponentChildren } from 'preact';
import { Tag } from '../../ui/index.ts';
import { VERDICT_TEXT, type Verdict } from '../../usecases/check/results.ts';

const MARKS = { pass: ['quiz', '✓'], fail: ['explain', '✗'], untested: ['off', '○'] } as const;

export function Section({ title, verdict, children }: { title: string; verdict: Verdict; children: ComponentChildren }) {
  const [tone, mark] = MARKS[verdict];
  return (
    <section>
      <header>
        <h2>{title}</h2>
        <Tag tone={tone}>
          <span aria-hidden="true">{mark} </span>
          {VERDICT_TEXT[verdict]}
        </Tag>
      </header>
      {children}
    </section>
  );
}
