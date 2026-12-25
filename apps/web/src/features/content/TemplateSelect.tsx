import { ownTemplate, type TemplateDoc } from '@kg/core';
import { quizTemplates } from '@kg/templates';
import { Field } from '../../ui/index.ts';

/** 从自己做的和自带的模板里选一个 */
export function TemplateSelect({ templates, value, onChange }: { templates: readonly TemplateDoc[]; value: string; onChange: (id: string) => void }) {
  return (
    <Field label="模板">
      {(control) => (
        <select {...control} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
          <option value="">点这里选</option>
          {templates.length > 0 && (
            <optgroup label="我的模板">
              {templates.map((one) => (
                <option key={one.id} value={ownTemplate(one.id)}>
                  {one.name}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="自带的模板">
            {[...quizTemplates.values()].map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </optgroup>
        </select>
      )}
    </Field>
  );
}
