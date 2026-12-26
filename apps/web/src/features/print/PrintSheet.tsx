import type { Family, Graph, Kid, Question } from '@kg/core';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, Checkbox, Notice, OptionGroup, Sheet } from '../../ui/index.ts';
import { loadFigure } from '../../usecases/content/figures.ts';
import { mistakeGroups, printPractice, type PrintGroup } from '../../usecases/family/print.ts';
import { kidView } from '../../usecases/family/store.ts';
import { clearPrint, printPaper, savePaper } from './output.ts';
import { Paper, type PaperGroup } from './Paper.tsx';

/** 先替家长勾几个：一次印太多，孩子做不完 */
const PICKED = 3;
/** 纸宽，和 paper.css 里的一样 */
const PAPER = 794;

const DAYS = [{ value: '7', label: '最近 7 天' }, { value: '30', label: '最近 30 天' }, { value: 'all', label: '全部' }] as const;
const EACH = [{ value: '3', label: '最近 3 道' }, { value: 'all', label: '全部' }] as const;
const PRACTICE = (['0', '2', '4', '6'] as const).map((value) => ({ value, label: value === '0' ? '不配' : `${value} 道` }));
type Value<T extends readonly { value: string }[]> = T[number]['value'];

/** 用到的一张题图；题图都在一起，读一张就全有了 */
const anyFigure = (groups: readonly PaperGroup[]): string | undefined =>
  groups
    .flatMap(({ node, mistakes, practice }) => [
      node.exampleFigure,
      ...[...mistakes.map(({ asked }) => asked), ...practice].flatMap((one) => [one?.figure, ...(one?.options ?? []).map((option) => option.figure)]),
    ])
    .find((id) => id !== undefined);

/** 打印错题：左边挑，右边看印出来的样子 */
export function PrintSheet({ kid, family, graph, onClose }: { kid: Kid; family: Family; graph: Graph; onClose: () => void }) {
  const [now] = useState(Date.now);
  const [days, setDays] = useState<Value<typeof DAYS>>('all');
  const [fixed, setFixed] = useState(false);
  const [each, setEach] = useState<Value<typeof EACH>>('3');
  const [count, setCount] = useState<Value<typeof PRACTICE>>('4');
  const [points, setPoints] = useState(true);
  const [answers, setAnswers] = useState(true);
  const [separate, setSeparate] = useState(false);
  /** 家长自己勾过、去掉过的；没动过的按先勾好的来 */
  const [chosen, setChosen] = useState<ReadonlyMap<string, boolean>>(new Map());
  /** 换一组练习 */
  const [round, setRound] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [saved, setSaved] = useState<'saved' | 'failed' | null>(null);

  const scope = { days: days === 'all' ? null : Number(days), fixed };
  const groups = useMemo(() => mistakeGroups(kid.id, family, graph, kidView(kid), scope, now), [family, graph, days, fixed]);
  const isOn = ({ node }: PrintGroup, i: number) => chosen.get(node.id) ?? i < PICKED;
  const picked = groups.filter(isOn);

  // 勾一个、去掉一个时，别的知识点的练习不跟着换
  const made = useRef(new Map<string, Question[]>());
  const practiceOf = (group: PrintGroup) => {
    const key = `${group.node.id}/${count}/${round}`;
    if (!made.current.has(key)) made.current.set(key, printPractice(group, Number(count)));
    return made.current.get(key)!;
  };
  const shown = picked.map((group) => ({ ...group, mistakes: each === 'all' ? group.mistakes : group.mistakes.slice(0, Number(each)), practice: practiceOf(group) }));
  const left = picked.reduce((sum, { mistakes }) => sum + mistakes.length, 0) - shown.reduce((sum, { mistakes }) => sum + mistakes.length, 0);

  // 题图另外放着，读好了才能印，不然纸上是空的
  const figure = anyFigure(shown);
  useEffect(() => {
    if (figure === undefined) return setState('ready');
    setState('loading');
    loadFigure(figure).then(() => setState('ready'), () => setState('failed'));
  }, [figure]);
  useEffect(() => clearPrint, []);
  useEffect(() => setSaved(null), [shown.length, count, round, points, answers, separate, each]);

  const paper = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => frame.current?.style.setProperty('--paper-zoom', String(Math.min(1, entry!.contentRect.width / PAPER))));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const name = `${kid.name}的错题本 ${new Date(now).getMonth() + 1}月${new Date(now).getDate()}日`;
  const print = () => {
    const title = document.title;
    document.title = name;
    printPaper(paper.current!);
    document.title = title;
  };
  const save = () => savePaper(paper.current!, name).then((result) => setSaved(result === 'saved' ? 'saved' : null), () => setSaved('failed'));
  const toggle = (id: string, on: boolean) => setChosen(new Map([...chosen, [id, on]]));

  return (
    <Sheet title={`打印${kid.name}的错题`} wide onClose={onClose}>
      <div class="print-desk">
        <div class="print-pick">
          <p class="label">哪段时间的</p>
          <OptionGroup label="哪段时间的" value={days} onChange={setDays} options={[...DAYS]} />
          <Checkbox label="已经订正过的也印" checked={fixed} onChange={setFixed} />
          <p class="label">
            哪些知识点
            {groups.length > 0 && <small>共 {groups.length} 个，勾了 {picked.length} 个</small>}
          </p>
          {groups.length === 0 ? (
            <Notice>{days === 'all' ? '没有要订正的错题。' : '这段时间没有错题，换长一点看看。'}</Notice>
          ) : (
            <ul class="pick-today">
              {groups.map((group, i) => (
                <li key={group.node.id}>
                  <Checkbox
                    checked={isOn(group, i)}
                    onChange={(on) => toggle(group.node.id, on)}
                    label={
                      <>
                        <b>{group.node.title}</b>
                        <small>{group.mistakes.length} 道不同的错题</small>
                      </>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <p class="label">每个知识点印几道原题</p>
          <OptionGroup label="每个知识点印几道原题" value={each} onChange={setEach} options={[...EACH]} />
          {left > 0 && <p class="muted">还有 {left} 道没印出来，选“全部”就都有。</p>}
          <p class="label">每个知识点配几道练习</p>
          <OptionGroup label="每个知识点配几道练习" value={count} onChange={setCount} options={PRACTICE} />
          {count !== '0' && (
            <Button variant="text" onClick={() => setRound(round + 1)}>
              换一组练习
            </Button>
          )}
          <p class="label">还要印</p>
          <Checkbox label="关键点和例题" checked={points} onChange={setPoints} />
          <Checkbox label="答案页，放在最后" checked={answers} onChange={setAnswers} />
          <Checkbox label="每个知识点另起一页，好放进活页本" checked={separate} onChange={setSeparate} />
        </div>
        <div class="print-view" ref={frame} role="region" aria-label="印出来的样子">
          {shown.length === 0 ? <p class="muted">先勾一个知识点，这里就能看到印出来的样子。</p> : <Paper kid={kid} groups={shown} now={now} points={points} answers={answers} separate={separate} paper={paper} />}
        </div>
      </div>
      <div class="sheet-foot">
        {state === 'failed' && <Notice tone="bad">题图没有打开，把应用关掉再打开一次。</Notice>}
        {saved === 'saved' && <Notice tone="good">存好了。打开这个文件，就能打印或者发给别人印。</Notice>}
        {saved === 'failed' && <Notice tone="bad">没有存成，请再试一次。</Notice>}
        <div class="pair">
          <Button wide disabled={shown.length === 0 || state !== 'ready'} onClick={print}>
            {shown.length === 0 ? '先勾一个' : state === 'loading' ? '正在读题图…' : `打印这 ${shown.length} 个`}
          </Button>
          <Button variant="soft" wide disabled={shown.length === 0 || state !== 'ready'} onClick={() => void save()}>
            存成文件
          </Button>
        </div>
        <p class="muted">点“打印”没有反应时，先存成文件，再打开它打印。</p>
      </div>
    </Sheet>
  );
}
