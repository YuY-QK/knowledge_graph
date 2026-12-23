import { ownTemplate, templateUsers, type Family, type Graph, type TemplateDoc } from '@kg/core';
import { quizTemplates } from '@kg/templates';
import { useMemo } from 'preact/hooks';
import { Button, Card, ConfirmButton, Figure, RichText } from '../../ui/index.ts';
import { dropTemplate } from '../../usecases/content/edit.ts';
import type { Dispatch } from '../app/state.ts';
import { useSave } from '../common/useSave.tsx';
import { categoryOf, CATEGORIES, sampleQuestions } from './templateDraft.ts';

/** 内容 · 模板：自己做的按类别排，自带的收在下面 */
export function TemplateList({ family, graph, dispatch }: { family: Family; graph: Graph; dispatch: Dispatch }) {
  const { templates } = family;
  return (
    <>
      <div class="content-actions">
        <Button wide onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'template' } })}>
          新建模板
        </Button>
      </div>
      <p class="muted">一个模板就是一种题。做好一次，能用到很多知识点上，每个知识点可以换自己的数字范围。</p>
      {CATEGORIES.map(({ value, name }) => {
        const own = templates.filter(({ body }) => categoryOf(body) === value);
        if (own.length === 0) return null;
        return (
          <details class="book-list" key={value} open>
            <summary>
              <b>{name}</b> {own.length} 个
            </summary>
            {own.map((one) => (
              <TemplateCard key={one.id} template={one} graph={graph} dispatch={dispatch} />
            ))}
          </details>
        );
      })}
      <details class="book-list" open={templates.length === 0}>
        <summary>
          <b>自带的模板</b> {quizTemplates.size} 个
        </summary>
        <ul>
          {[...quizTemplates.values()].map((one) => (
            <li key={one.id}>
              <span class="about">
                {one.name}
                <small>{one.description}</small>
              </span>
              <Button variant="soft" aria-label={`用到知识点：${one.name}`} onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'useTemplate', template: one.id } })}>
                用它
              </Button>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

function TemplateCard({ template, graph, dispatch }: { template: TemplateDoc; graph: Graph; dispatch: Dispatch }) {
  const save = useSave();
  const [sample] = useMemo(() => sampleQuestions(template, 1), [template]);
  const users = templateUsers(graph, template.id);
  const open = (overlay: Parameters<Dispatch>[0] & { type: 'openOverlay' }) => () => dispatch(overlay);
  return (
    <Card title={template.name}>
      {sample && (
        <div class="template-sample">
          <RichText text={sample.prompt} />
          {sample.visual && <Figure spec={sample.visual} />}
        </div>
      )}
      <p>{users.length === 0 ? '还没有用到知识点上' : `用在 ${users.length} 个知识点：${users.slice(0, 3).map((node) => node.title).join('、')}${users.length > 3 ? ' 等' : ''}`}</p>
      <div class="row">
        <Button aria-label={`用到知识点：${template.name}`} onClick={open({ type: 'openOverlay', overlay: { type: 'useTemplate', template: ownTemplate(template.id) } })}>
          用到知识点
        </Button>
        <Button variant="soft" aria-label={`改模板：${template.name}`} onClick={open({ type: 'openOverlay', overlay: { type: 'template', id: template.id } })}>
          改
        </Button>
        <Button variant="soft" aria-label={`复制模板：${template.name}`} onClick={open({ type: 'openOverlay', overlay: { type: 'template', copy: template.id } })}>
          复制
        </Button>
        <ConfirmButton
          aria-label={`删除模板：${template.name}`}
          confirm={users.length ? `再点一次，${users.length} 个知识点不再出这种题` : '再点一次就删除'}
          disabled={save.busy}
          onConfirm={() => void save.run(() => dropTemplate(template.id))}
        >
          删除
        </ConfirmButton>
      </div>
      {save.error}
    </Card>
  );
}
