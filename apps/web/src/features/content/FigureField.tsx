import type { VisualSpec } from '@kg/core';
import { visualTemplates, type ParamSpec } from '@kg/templates';
import { useState } from 'preact/hooks';
import { Button, Checkbox, Field, Figure } from '../../ui/index.ts';

/** 图上的数可以跟着哪些会变的数走 */
export interface Letter {
  letter: string;
  name: string;
}

type NumberSpec = Extract<ParamSpec, { kind: 'number' }>;

/** 图上的一个数：填死，跟着某个会变的数，或者写算式 */
function FigureNumber({ spec, value, letters, fresh, onChange }: { spec: NumberSpec; value: number | string; letters: Letter[]; fresh: string | null; onChange: (value: number | string) => void }) {
  const mode = typeof value === 'number' || value === '' ? '#fixed' : letters.some((one) => one.letter === value) ? value : '#formula';
  return (
    <div class="figure-number">
      <Field label={spec.label}>
        {(control) => (
          <select
            {...control}
            value={mode}
            onChange={(event) => {
              const next = event.currentTarget.value;
              onChange(next === '#fixed' ? spec.default : next === '#formula' ? `${letters[0]?.letter ?? 'a'}+1` : next);
            }}
          >
            <option value="#fixed">不变</option>
            {letters.map((one) => (
              <option key={one.letter} value={one.letter}>
                {one.name}
              </option>
            ))}
            {fresh && <option value={fresh}>每次都变（新的 [{fresh}]）</option>}
            {letters.length > 0 && <option value="#formula">写算式</option>}
          </select>
        )}
      </Field>
      {(mode === '#fixed' || mode === '#formula') && (
        <input
          class="figure-value"
          type="text"
          autocomplete="off"
          aria-label={mode === '#fixed' ? `${spec.label}：填一个数` : `${spec.label}：算式`}
          inputMode={mode === '#fixed' ? 'numeric' : 'text'}
          value={value}
          onInput={(event) => {
            const text = event.currentTarget.value;
            onChange(/^-?\d+$/.test(text.trim()) ? Number(text) : text);
          }}
        />
      )}
    </div>
  );
}

interface Props {
  value: VisualSpec | null;
  letters: Letter[];
  /** 可以从图上新加一个会变的数时，用这个字母 */
  fresh: string | null;
  /** 可以不要图 */
  optional?: boolean;
  onChange: (value: VisualSpec | null) => void;
}

/** 换一种图。原来跟着变的数，在新的图上也用上，题目和答案就不用重写 */
function figureOf(id: string, old: VisualSpec | null): VisualSpec {
  const numbers = (one: string) => (visualTemplates.get(one)?.params ?? []).filter((spec) => spec.kind === 'number');
  const used = old ? [...new Set(numbers(old.type).map((spec) => old[spec.key]).filter((value) => typeof value === 'string' && /^[a-z]$/.test(value)))] : [];
  const specs = numbers(id);
  return {
    type: id,
    ...Object.fromEntries((visualTemplates.get(id)?.params ?? []).map((spec) => [spec.key, spec.default])),
    ...Object.fromEntries(used.slice(0, specs.length).map((letter, i) => [specs[i]!.key, letter])),
  } as VisualSpec;
}

/** 选一种图，说明图上每个数怎么来 */
export function FigureField({ value, letters, fresh, optional = false, onChange }: Props) {
  const [picking, setPicking] = useState(false);
  const template = value && visualTemplates.get(value.type);
  if (!template || picking) {
    return (
      <>
        <div class="figure-list" role="group" aria-label="选一种图">
          {[...visualTemplates.values()].map((one) => (
            <button
              type="button"
              key={one.id}
              aria-pressed={one.id === value?.type}
              onClick={() => {
                if (one.id !== value?.type) onChange(figureOf(one.id, value));
                setPicking(false);
              }}
            >
              <span aria-hidden="true">
                <Figure spec={{ type: one.id }} />
              </span>
              {one.name}
            </button>
          ))}
        </div>
        {picking && (
          <Button variant="soft" onClick={() => setPicking(false)}>
            不换了
          </Button>
        )}
      </>
    );
  }
  const set = (key: string, next: VisualSpec[string]) => onChange({ ...value, [key]: next });
  return (
    <>
      <div class="figure-now">
        <b>{template.name}</b>
        <Button variant="soft" onClick={() => setPicking(true)}>
          换一种图
        </Button>
        {optional && (
          <Button variant="soft" onClick={() => onChange(null)}>
            不要图
          </Button>
        )}
      </div>
      <div class="figure-params">
        {template.params.map((spec) => {
          const now = value[spec.key] ?? spec.default;
          if (spec.kind === 'number') {
            return <FigureNumber key={spec.key} spec={spec} value={now as number | string} letters={letters} fresh={fresh} onChange={(next) => set(spec.key, next)} />;
          }
          if (spec.kind === 'toggle') return <Checkbox key={spec.key} label={spec.label} checked={now === true} onChange={(next) => set(spec.key, next)} />;
          if (spec.kind !== 'choice') return null;
          return (
            <Field key={spec.key} label={spec.label}>
              {(control) => (
                <select {...control} value={String(now)} onChange={(event) => set(spec.key, event.currentTarget.value)}>
                  {spec.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          );
        })}
      </div>
    </>
  );
}
