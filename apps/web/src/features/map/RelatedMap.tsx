import {
  foldLabel, gradeName, labelWidth, layoutRadial, subjectName, subjectOf,
  type Family, type Graph, type Point, type RadialGroup, type RelatedGroup, type RelatedKind,
} from '@kg/core';
import type { ComponentChildren, CSSProperties } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Icon, IconButton } from '../../ui/index.ts';
import { relatedNodes, themesOf } from '../../usecases/content/themes.ts';
import { Star } from './Star.tsx';
import type { StarInfo } from './stars.ts';
import { useViewport } from './useViewport.ts';
import './related.css';

interface Props {
  infos: readonly StarInfo[];
  graph: Graph;
  family: Family;
  /** 中间是哪颗；没有就看 theme */
  selected: string | null;
  /** 正在看的主题；null 是全部主题 */
  theme: string | null;
  resetKey: string;
  onOpen: (node: string) => void;
  onTheme: (theme: string | null) => void;
  tools: ComponentChildren;
}

const KIND_NAME: Record<Exclude<RelatedKind, 'theme'>, string> = {
  before: '要先会', after: '学会它就能学', mixed: '容易弄混', linked: '家长连的', unit: '同一单元',
};
/** 主题、年级、几大块轮着用的颜色 */
const TONES = ['tone-a', 'tone-b', 'tone-c', 'tone-d', 'tone-e'];

interface Leaf {
  id: string;
  title: string;
}
/** 画出来的一组：中间一个名字，外面几颗 */
interface Group {
  key: string;
  name: string;
  tone: string;
  leaves: Leaf[];
  side?: RadialGroup['side'];
  more?: number;
  /** 点名字去看哪个主题 */
  theme?: string;
}

/** 走过的路最多记这么多 */
const MAX_TRAIL = 30;

/** 联想图：中间一颗，往外是和它有关的几组。点哪颗，哪颗就到中间 */
export function RelatedMap({ infos, graph, family, selected, theme: picked, resetKey, onOpen, onTheme, tools }: Props) {
  const themes = themesOf(graph);
  // 主题可能因为改了知识点的名字没有了
  const theme = themes.all.find(({ name }) => name === picked) ?? null;
  const center = selected ?? (theme ? `theme/${theme.name}` : '');
  const infoOf = new Map(infos.map((info) => [info.node.id, info]));
  const titleOf = (id: string) => graph.byId.get(id)!.title;

  const [trail, setTrail] = useState<string[]>([]);
  useEffect(() => {
    if (selected !== null) setTrail((all) => (all.at(-1) === selected ? all : [...all, selected].slice(-MAX_TRAIL)));
  }, [selected]);
  /** 上一颗；现在看的那颗也在路上，跳过它 */
  const before = trail.filter((id) => infoOf.has(id)).findLast((id) => id !== selected);
  const goBack = () => {
    setTrail(trail.slice(0, trail.lastIndexOf(before!) + 1));
    onOpen(before!);
  };

  const groups = useMemo((): Group[] => {
    const leaves = (ids: readonly string[]): Leaf[] => ids.map((id) => ({ id, title: titleOf(id) }));
    if (selected !== null) {
      let tone = 0;
      return relatedNodes(graph, family, selected).map((group: RelatedGroup) => ({
        key: group.kind + (group.theme ?? ''),
        leaves: leaves(group.nodes),
        more: group.more,
        ...(group.kind === 'theme'
          ? { name: group.theme!, theme: group.theme!, tone: TONES[tone++ % TONES.length]! }
          : { name: KIND_NAME[group.kind], tone: `tone-${group.kind}` }),
        ...(group.kind === 'before' && { side: 'left' as const }),
        ...(group.kind === 'after' && { side: 'right' as const }),
      }));
    }
    if (theme) {
      const grades = new Map<number, string[]>();
      for (const id of theme.nodes) {
        const { grade } = graph.byId.get(id)!.book;
        grades.set(grade, [...(grades.get(grade) ?? []), id]);
      }
      return [...grades].map(([grade, ids], i) => ({ key: `grade${grade}`, name: gradeName(grade), tone: TONES[i % TONES.length]!, leaves: leaves(ids) }));
    }
    const areas = [...new Set(themes.all.map(({ area }) => area))];
    return areas.map((area, i) => ({
      key: area,
      name: area,
      tone: TONES[i % TONES.length]!,
      leaves: themes.all.filter((one) => one.area === area).map(({ name }) => ({ id: name, title: name })),
    }));
  }, [graph, family.links, selected, theme]);
  const layout = useMemo(() => ({ ...layoutRadial(groups, center === '' ? 44 : undefined), bands: [] }), [groups]);
  const viewport = useViewport({ content: layout, resetKey: `${resetKey}/${center}`, target: layout.center, selected: undefined, least: 0.62 });

  /** 从中间散开：先从中心的位置出发，越后面的越晚一点 */
  const from = (at: Point, order: number) =>
    ({ '--dx': `${layout.center.x - at.x}px`, '--dy': `${layout.center.y - at.y}px`, animationDelay: `${Math.min(order * 18, 420)}ms` }) as CSSProperties;
  const lit = (ids: readonly string[]) => ids.filter((id) => infoOf.get(id)?.star.state === 'lit').length;
  const middle = selected === null ? undefined : infoOf.get(selected);
  const subject = graph.nodes[0] ? subjectName(subjectOf(graph.nodes[0])) : '';
  let order = 0;

  return (
    <div class="star-map related">
      <nav class="books crumbs" aria-label="联想图看到哪">
        <button type="button" aria-pressed={center === ''} onClick={() => onTheme(null)}>
          全部主题
        </button>
        {theme && (
          <button type="button" aria-pressed={selected === null} onClick={() => onTheme(theme.name)}>
            <Icon name="go" />
            {theme.name}
          </button>
        )}
        {before !== undefined && (
          <button type="button" class="step-back" onClick={goBack}>
            <Icon name="undo" />
            上一颗：{titleOf(before)}
          </button>
        )}
      </nav>
      <svg class="stars" ref={viewport.svg} {...viewport.handlers} role="group" aria-label="联想图">
        <defs>
          <radialGradient id="star-halo">
            <stop offset="35%" stop-color="var(--star)" stop-opacity={0.75} />
            <stop offset="100%" stop-color="var(--star)" stop-opacity={0} />
          </radialGradient>
          <linearGradient id="star-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--star-glow)" />
            <stop offset="70%" stop-color="var(--star-2)" />
          </linearGradient>
          <radialGradient id="related-core">
            <stop offset="0%" stop-color="var(--edge)" stop-opacity={0.38} />
            <stop offset="100%" stop-color="var(--edge)" stop-opacity={0} />
          </radialGradient>
        </defs>
        <g ref={viewport.bands} />
        <g ref={viewport.group} data-map-view>
          <g key={center}>
            <g class="orbits" aria-hidden="true" transform={`translate(${layout.center.x} ${layout.center.y})`}>
              <circle r={150} />
              {layout.orbits.map(({ rx, ry }, i) => (
                <ellipse key={i} rx={rx} ry={ry} />
              ))}
            </g>
            <g aria-hidden="true">
              {groups.map((group, i) => {
                const hub = layout.groups[i]!;
                return (
                  <g key={group.key} class={`rays ${group.tone}`}>
                    <path class="trunk" pathLength={1} d={`M${layout.center.x} ${layout.center.y}Q${(layout.center.x + hub.x) / 2} ${hub.y} ${hub.x} ${hub.y}`} />
                    {hub.leaves.map((leaf) => {
                      const start = hub.x + (hub.left ? -1 : 1) * (hubSize(group).width / 2);
                      const half = (start + leaf.x) / 2;
                      return <path key={leaf.id} pathLength={1} d={`M${start} ${hub.y}C${half} ${hub.y} ${half} ${leaf.y} ${leaf.x} ${leaf.y}`} />;
                    })}
                  </g>
                );
              })}
            </g>
            {groups.map((group, i) => {
              const at = layout.groups[i]!;
              return (
                <g key={group.key} class={group.tone}>
                  <g class="fly" style={from(at, order++)}>
                    <Hub group={group} at={at} onTheme={(name) => viewport.canOpen() && onTheme(name)} />
                  </g>
                  {at.leaves.map((leaf, j) => {
                    const { id, title } = group.leaves[j]!;
                    const info = infoOf.get(id);
                    return (
                      <g key={id} class="fly" style={from(leaf, order++)}>
                        {center !== '' && info ? (
                          <Star
                            info={{ ...info, selected: false }}
                            at={leaf}
                            place={leaf.left ? 'left' : 'right'}
                            lines={foldLabel(title)}
                            onOpen={() => onOpen(id)}
                            onActivate={() => viewport.canOpen() && onOpen(id)}
                            onFocus={(element) => element.matches(':focus-visible') && viewport.reveal(leaf)}
                          />
                        ) : (
                          <Bubble name={title} count={themes.all.find(({ name }) => name === title)!.nodes.length} lit={lit(themes.all.find(({ name }) => name === title)!.nodes)} at={leaf} left={leaf.left} onOpen={() => onTheme(title)} canOpen={viewport.canOpen} onFocus={() => viewport.reveal(leaf)} />
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
            <g class="middle" transform={`translate(${layout.center.x} ${layout.center.y})`}>
              {middle ? (
                <Star info={{ ...middle, selected: false, next: false }} at={{ x: 0, y: 0 }} place="middle" lines={foldLabel(middle.node.title, 8 * 15)} onOpen={() => onOpen(middle.node.id)} onActivate={() => undefined} onFocus={() => undefined} />
              ) : (
                <g class="sun" aria-hidden="true">
                  <circle r={46} />
                  {(theme ? foldLabel(theme.name, 4 * 15 + 1) : [subject]).map((line, i, all) => (
                    <text key={line} class={theme ? '' : 'big'} y={(theme ? 5 : 8) + (i - (all.length - 1) / 2) * 19}>
                      {line}
                    </text>
                  ))}
                  <text class="count" y={66}>
                    {theme ? `${theme.nodes.length} 颗，亮了 ${lit(theme.nodes)} 颗` : `${themes.all.length} 个主题`}
                  </text>
                </g>
              )}
            </g>
          </g>
        </g>
      </svg>
      <p class="tip">{center === '' ? '点一个主题，看看里面有哪些星星' : '点哪颗，哪颗就到中间'}</p>
      <p class="far-hint">点哪里，就放大哪里</p>
      <div class="map-tools">
        {tools}
        <IconButton label="缩小" onClick={() => viewport.zoom(0.8)}>
          <Icon name="minus" />
        </IconButton>
        <IconButton label="放大" onClick={() => viewport.zoom(1.25)}>
          <Icon name="plus" />
        </IconButton>
        <button type="button" onClick={viewport.fit}>
          全图
        </button>
      </div>
    </div>
  );
}

const hubLines = ({ name }: Group) => foldLabel(name, 6 * 15);
const hubSize = (group: Group) => ({
  width: Math.max(...hubLines(group).map(labelWidth), group.more ? 62 : 0) + 30,
  height: 28 + hubLines(group).length * 18 + (group.more ? 16 : 0) - 2,
});

/** 一组的名字。主题能点，去看里面全部的 */
function Hub({ group, at, onTheme }: { group: Group; at: Point; onTheme: (theme: string) => void }) {
  const lines = hubLines(group);
  const { width, height } = hubSize(group);
  const { theme, more = 0 } = group;
  const top = -(lines.length * 18 + (more > 0 ? 16 : 0)) / 2 + 14;
  const body = (
    <>
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={20} />
      {lines.map((line, i) => (
        <text key={line} y={top + i * 18}>
          {line}
        </text>
      ))}
      {more > 0 && (
        <text class="more" y={top + lines.length * 18 - 1}>
          还有 {more} 颗
        </text>
      )}
    </>
  );
  const place = `translate(${at.x} ${at.y})`;
  if (theme === undefined) return <g class="hub" transform={place}>{body}</g>;
  return (
    <g
      class="hub go"
      transform={place}
      role="button"
      tabIndex={0}
      aria-label={`主题：${theme}${more > 0 ? `，还有 ${more} 颗没列出来` : ''}`}
      onClick={() => onTheme(theme)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onTheme(theme);
      }}
    >
      {body}
    </g>
  );
}

interface BubbleProps {
  name: string;
  count: number;
  lit: number;
  at: Point;
  left: boolean;
  onOpen: () => void;
  canOpen: () => boolean;
  onFocus: () => void;
}

/** 全部主题里的一个：圆圈里是有几颗星，外面一圈是亮了多少 */
function Bubble({ name, count, lit, at, left, onOpen, canOpen, onFocus }: BubbleProps) {
  const sign = left ? -1 : 1;
  const width = 62 + labelWidth(name) * 1.14;
  return (
    <g
      class="bubble"
      transform={`translate(${at.x} ${at.y})`}
      data-theme={name}
      role="button"
      tabIndex={0}
      aria-label={`${name}，${count} 颗，亮了 ${lit} 颗`}
      onClick={() => canOpen() && onOpen()}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onOpen();
      }}
      onFocus={(event) => event.currentTarget.matches(':focus-visible') && onFocus()}
    >
      <rect class="hit" x={left ? 24 - width : -24} y={-24} width={width} height={48} rx={24} />
      <circle r={18} />
      {lit > 0 && <circle class="done" r={18} pathLength={1} stroke-dasharray={`${lit / count} 1`} transform="rotate(-90)" />}
      <text class="number" y={5}>
        {count}
      </text>
      <text class="name" x={sign * 28} y={5} text-anchor={left ? 'end' : 'start'}>
        {name}
      </text>
    </g>
  );
}
