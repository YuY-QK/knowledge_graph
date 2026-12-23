import type { Json } from '@kg/core';
import type { ParamSpec } from '@kg/templates';
import { useState } from 'preact/hooks';
import { Checkbox, Field, type FieldControl } from '../../ui/index.ts';

export type Params = Record<string, Json>;

export const defaults = (specs: readonly ParamSpec[]): Params => Object.fromEntries(specs.map((spec) => [spec.key, spec.default as Json]));

/** 空着的、不是数的都记成 null，检查参数时会说该填什么 */
const readNumber = (typed: string): Json => {
  const text = typed.trim().replace(/^[−－–]/, '-');
  return /^-?\d+(\.\d*)?$/.test(text) ? Number(text) : null;
};

/** 填数的框。正打着的字照原样留着，比如 0. 后面还要接着打 */
function NumberInput({ control, value, signed, onChange }: { control: FieldControl; value: Json | undefined; signed: boolean; onChange: (value: Json) => void }) {
  const [text, setText] = useState('');
  const now = typeof value === 'number' ? value : null;
  return (
    <input
      {...control}
      type="text"
      // 手机的数字键盘上没有负号
      inputMode={signed ? 'text' : 'decimal'}
      autocomplete="off"
      value={readNumber(text) === now ? text : String(now ?? '')}
      onInput={(event) => {
        setText(event.currentTarget.value);
        onChange(readNumber(event.currentTarget.value));
      }}
    />
  );
}

function ParamField({ spec, value, onChange }: { spec: ParamSpec; value: Json | undefined; onChange: (value: Json) => void }) {
  const number = (label: string, now: Json | undefined, change: (value: Json) => void) => (
    <Field label={label}>
      {(control) => <NumberInput control={control} value={now} signed={(spec.kind === 'number' || spec.kind === 'range') && spec.min < 0} onChange={change} />}
    </Field>
  );
  switch (spec.kind) {
    case 'number':
      return number(spec.label, value, onChange);
    case 'range': {
      const [from, to] = Array.isArray(value) ? value : [];
      return (
        <div class="two">
          {number(`${spec.label}：从`, from, (next) => onChange([next, to ?? null]))}
          {number(`${spec.label}：到`, to, (next) => onChange([from ?? null, next]))}
        </div>
      );
    }
    case 'choice':
      return (
        <Field label={spec.label}>
          {(control) => (
            <select {...control} value={String(value)} onChange={(event) => onChange(event.currentTarget.value)}>
              {spec.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      );
    case 'multi': {
      const chosen = Array.isArray(value) ? value : [];
      return (
        <fieldset class="ticks">
          <legend>{spec.label}</legend>
          {spec.options.map((option) => (
            <Checkbox
              key={option.value}
              label={option.label}
              checked={chosen.includes(option.value)}
              // 按说明里的顺序存，勾选的先后不影响结果
              onChange={(on) => onChange(spec.options.map((o) => o.value).filter((o) => (o === option.value ? on : chosen.includes(o))))}
            />
          ))}
        </fieldset>
      );
    }
    case 'toggle':
      return <Checkbox label={spec.label} checked={value === true} onChange={onChange} />;
  }
}

/** 按参数说明自动排出来的表单 */
export function ParamFields({ specs, params, onChange }: { specs: readonly ParamSpec[]; params: Params; onChange: (params: Params) => void }) {
  return (
    <>
      {specs.map((spec) => (
        <ParamField key={spec.key} spec={spec} value={params[spec.key]} onChange={(value) => onChange({ ...params, [spec.key]: value })} />
      ))}
    </>
  );
}
