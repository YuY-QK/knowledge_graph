import { hasOpenTask, type DayWork, type Family, type Graph, type Kid, type KidView, type MistakeCause, type WeakSpot } from '@kg/core';
import { useState } from 'preact/hooks';
import { Bars, Button, Icon, Notice, OptionGroup } from '../../ui/index.ts';
import { waitingFor } from '../../usecases/family/explain.ts';
import { assign } from '../../usecases/family/parent.ts';
import { hasQuiz } from '../../usecases/family/quiz.ts';
import { reportOf } from '../../usecases/family/report.ts';
import { todayRoute } from '../../usecases/family/route.ts';
import type { Dispatch } from '../app/state.ts';
import { bookName, CAUSE_NAME, describeReason, describeWhen } from '../common/describe.ts';
import { useSave } from '../common/useSave.tsx';
import { describeStep } from '../route/describe.ts';
import './report.css';

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  view: KidView;
  dispatch: Dispatch;
}

type Range = '7' | '30';
const CAUSES: MistakeCause[] = ['lost', 'slip', 'misread'];

/** 2026-12-05 写成 12月5日 */
const dayName = (day: string) => `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`;
const weekday = (day: string) => `周${'日一二三四五六'[new Date(`${day}T12:00:00`).getDay()]}`;

/** 学习情况：今天做到哪了，最近学得怎么样，哪里要帮一把 */
export function Report({ kid, family, graph, view, dispatch }: Props) {
  const [range, setRange] = useState<Range>('7');
  const report = reportOf(kid, family, Number(range));
  const titleOf = (id: string) => graph.byId.get(id)!.title;
  const waiting = waitingFor(family, graph, kid.id).length;
  const tile = (name: string, value: number, rest: string) => (
    <div class="block">
      <dt>{name}</dt>
      <dd>
        <b>{value}</b> {rest}
      </dd>
    </div>
  );
  return (
    <div class="report">
      <div class="report-top">
        <h2>{kid.name}的学习情况</h2>
        <OptionGroup label="看几天" value={range} onChange={setRange} options={[{ value: '7', label: '近 7 天' }, { value: '30', label: '近 30 天' }]} />
      </div>
      {waiting > 0 && (
        <Notice>
          有 {waiting} 个讲解等你评价。
          <Button variant="text" onClick={() => dispatch({ type: 'parentTab', tab: 'todo' })}>
            去评价
          </Button>
        </Notice>
      )}
      <Progress kid={kid} family={family} graph={graph} view={view} />
      <dl class="tiles-row">
        {tile('学了几天', report.active, `天，共 ${range} 天`)}
        {tile('新点亮', report.lit, `颗，${range === '7' ? '上个 7 天' : '上个 30 天'} ${report.litBefore} 颗`)}
        {tile('错题订正了', report.fixed, `道，共 ${report.wrong} 道`)}
        {tile('该复习的', report.dim, '颗变暗')}
      </dl>
      <div class="report-main">
        <div class="report-side">
          <Daily days={report.days} short={range === '7'} />
          <section class="block">
            <h3>{report.wrong === 0 ? '这几天没有错题' : `${report.wrong} 道错题，错在哪`}</h3>
            {report.wrong > 0 && (
              <ul class="why">
                {[...CAUSES, 'none' as const].filter((cause) => cause !== 'none' || report.causes.none > 0).map((cause) => (
                  <li key={cause}>
                    <span>{cause === 'none' ? '没标' : CAUSE_NAME[cause]}</span>
                    <div>
                      <i style={{ width: `${(report.causes[cause] / Math.max(...Object.values(report.causes))) * 100}%` }} />
                    </div>
                    <b>{report.causes[cause]} 道</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <section class="block weak">
          <h3>{report.weak && report.weak.length > 0 ? `最薄弱的 ${report.weak.length} 个地方` : '薄弱的地方'}</h3>
          {report.weak === null ? (
            <p class="muted">再做几天才看得出来。现在做的题还太少，先不下结论。</p>
          ) : report.weak.length === 0 ? (
            <p class="muted">这几天没有发现薄弱的地方。</p>
          ) : (
            <ol>
              {report.weak.map((spot) => (
                <Weak key={spot.node} spot={spot} kid={kid} family={family} graph={graph} titleOf={titleOf} dispatch={dispatch} />
              ))}
            </ol>
          )}
          {report.advice && (
            <Notice tone="good" title={range === '7' ? '这周建议先做' : '建议先做'}>
              补“{titleOf(report.advice.node)}”。有 {report.advice.mistakes} 道错题可能和它有关，补好它再往下做。
            </Notice>
          )}
        </section>
      </div>
    </div>
  );
}

/** 今天的路线做到第几步 */
function Progress({ kid, family, graph, view }: Omit<Props, 'dispatch'>) {
  const { steps, current, startedAt } = todayRoute(kid, family, graph);
  const title =
    steps.length === 0 ? '今天没有要做的' : startedAt === null ? '今天还没开始' : current < 0 ? `今天 ${steps.length} 步都做完了` : `今天：第 ${current + 1} 步，共 ${steps.length} 步`;
  return (
    <section class="block today-steps">
      <div>
        <h3>{title}</h3>
        <p class="muted">{startedAt !== null ? `${describeWhen(startedAt, Date.now())} 开始` : steps.length > 0 ? `排了 ${steps.length} 步` : '星星都亮着'}</p>
      </div>
      {steps.length > 0 && (
        <ol>
          {steps.map((step, i) => {
            const { title, about } = describeStep(step, graph, (id) => view.star(id).state !== 'unlearned');
            const doing = startedAt !== null && i === current;
            const share = step.done ? 100 : doing ? Math.max(12, (1 - step.left.length / Math.max(1, step.nodes.length)) * 100) : 0;
            return (
              <li key={i}>
                <i style={{ '--share': `${share}%` }} aria-hidden="true" />
                <b>
                  {step.done && <Icon name="check" />}
                  {title}
                </b>
                <span>{about}</span>
                <small>{step.done ? '做完了' : doing ? '正在做' : '还没做'}</small>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function Daily({ days, short }: { days: DayWork[]; short: boolean }) {
  const top = Math.max(0, ...days.map(({ questions }) => questions ?? 0));
  const peak = days.findLastIndex(({ questions }) => questions === top);
  const untold = days.some(({ questions }) => questions === null);
  const total = days.reduce((sum, { questions }) => sum + (questions ?? 0), 0);
  return (
    <section class="block">
      <h3>每天做了几道题</h3>
      <Bars
        label="每天做了几道题"
        hint={`一共 ${total} 道`}
        bars={days.map(({ day, times, questions }, i) => ({
          value: questions ?? 0,
          label: short ? (i === days.length - 1 ? '今天' : weekday(day)) : (days.length - 1 - i) % 7 === 0 ? `${Number(day.slice(5, 7))}/${Number(day.slice(8))}` : '',
          // 30 天太密，只写最多的那天
          mark: short ? (times === 0 ? '没学' : questions === null ? '学了' : String(questions)) : questions !== null && top > 0 && i === peak ? String(questions) : '',
          about: `${dayName(day)}：${times === 0 ? '没学' : questions === null ? '学了，没有题数' : `做了 ${questions} 道`}`,
        }))}
      />
      {untold && <p class="muted">讲解和以前的记录没有题数，只知道那天学了。</p>}
    </section>
  );
}

interface WeakProps {
  spot: WeakSpot;
  kid: Kid;
  family: Family;
  graph: Graph;
  titleOf: (id: string) => string;
  dispatch: Dispatch;
}

function Weak({ spot, kid, family, graph, titleOf, dispatch }: WeakProps) {
  const save = useSave();
  const { node, wrong, careless, open, star, root } = spot;
  const facts = [
    wrong > 0 && `错 ${wrong} 道`,
    open > 0 && `还有 ${open} 道没订正`,
    star.state === 'dim' && `变暗 ${star.daysOver} 天了`,
  ].filter(Boolean);
  const why = root
    ? `根源可能是${bookName(graph.byId.get(root.id)!.book)}的“${titleOf(root.id)}”：${describeReason(root.reasons[0]!, titleOf)}`
    : wrong > 0 && careless * 2 > wrong
      ? '做法会，多半是算错或看错题'
      : wrong + open > 0
        ? '前面要先会的都学过，再练练它自己'
        : '没有错题，复习一下就行';
  const target = graph.byId.get(root?.id ?? node)!;
  const kind = hasQuiz(target) ? 'quiz' : 'explain';
  const done = hasOpenTask(family, kid.id, target.id, kind);
  const label = done ? '已布置' : root ? '先补根源' : wrong + open === 0 ? '布置复习' : kind === 'quiz' ? '布置做题' : '布置讲一讲';
  return (
    <li>
      <div>
        <Button variant="text" onClick={() => dispatch({ type: 'openNode', node })}>
          {titleOf(node)}
        </Button>
        <p class="muted">{facts.join('，')}</p>
        <p>{why}</p>
        {save.error}
      </div>
      <Button variant="soft" disabled={done || save.busy} aria-label={`${label}：${target.title}`} onClick={() => void save.run(() => assign({ kid: kid.id, node: target.id, kind }))}>
        {label}
      </Button>
    </li>
  );
}
