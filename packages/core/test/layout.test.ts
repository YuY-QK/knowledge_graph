import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  bookOrder, buildGraph, foldLabel, labelWidth, layoutStarMap, OTHER_THEME, shiftBox, starBox, subjectGraph, themeBox,
  type Box, type Graph, type NodeDoc, type SpotsDoc, type StarMapLayout, type Subject, type ThemesDoc,
} from '../src/index.ts';

const json = (name: string) => JSON.parse(readFileSync(new URL(`../../content/${name}.json`, import.meta.url), 'utf8'));
const PRESET = [...json('nodes'), ...json('science/nodes'), ...json('english/nodes'), ...json('chinese/nodes')] as NodeDoc[];
const THEMES = json('themes') as Record<Subject, ThemesDoc>;
const SPOTS = json('star-map') as Record<Subject, SpotsDoc>;
const SUBJECTS = ['math', 'science', 'english', 'chinese'] as const;

type Layer = Parameters<typeof buildGraph>[1];
const graphOf = (subject: Subject, layer: Layer = []) => subjectGraph(buildGraph(PRESET, layer), subject);
const layoutOf = (subject: Subject, layer: Layer = []) => layoutStarMap(graphOf(subject, layer), THEMES[subject], SPOTS[subject]);

/** 每颗星和每个主题名占的地方，互相都不碰，也都在图里面 */
function check(graph: Graph, map: StarMapLayout) {
  const boxes: (Box & { what: string })[] = [
    ...graph.nodes.map(({ id, title }) => ({ what: title, ...shiftBox(starBox(title), map.stars.get(id)!) })),
    ...map.themes.map(({ name, at }) => ({ what: `主题${name}`, ...shiftBox(themeBox(name), at) })),
  ];
  const hits = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map((b) => `${a.what} 压着 ${b.what}`));
  expect(hits).toEqual([]);
  expect(boxes.filter((box) => box.left < 0 || box.top < 0 || box.right > map.width || box.bottom > map.height).map(({ what }) => what)).toEqual([]);
}

describe.each(SUBJECTS)('自带的星图：%s', (subject) => {
  const doc = THEMES[subject];
  const graph = graphOf(subject);
  const map = layoutOf(subject);
  const listed = doc.areas.flatMap(({ themes }) => themes.flatMap(({ nodes }) => nodes));
  const names = doc.areas.flatMap(({ themes }) => themes.map(({ name }) => name));

  it('归类表：每个知识点正好在一团，没有多的', () => {
    expect([...listed].sort()).toEqual(graph.nodes.map(({ id }) => id).sort());
    expect(new Set(names).size).toBe(names.length);
    expect(map.themes.map(({ name }) => name)).toEqual(names);
  });
  it('每颗星、每个主题都事先算好了位置，没有多的', () => {
    expect(Object.keys(SPOTS[subject].stars).sort()).toEqual([...listed].sort());
    expect(Object.keys(SPOTS[subject].themes).sort()).toEqual([...names].sort());
  });
  it('名字不压着别的，都在图里', () => check(graph, map));
  it('同一团的在一起：离自己的主题名比离别的都近的占大多数', () => {
    const near = graph.nodes.filter(({ id }) => {
      const { x, y } = map.stars.get(id)!;
      const [first] = [...map.themes].sort((a, b) => Math.hypot(a.at.x - x, a.at.y - y) - Math.hypot(b.at.x - x, b.at.y - y));
      return first === map.themeOf.get(id);
    });
    expect(near.length / graph.nodes.length).toBeGreaterThan(0.75);
  });
  it('每团都从主题名连得到每一颗', () => {
    for (const { nodes, roots } of map.themes) {
      const reached = new Set(roots);
      for (const { from, to, across } of map.branches) if (!across && reached.has(from)) reached.add(to);
      expect(nodes.filter((id) => !reached.has(id))).toEqual([]);
    }
  });
  it('没有先后的关系：两头都有，不在同一团，不和要先会的重复', () => {
    expect(map.kin).toHaveLength(doc.kin.length);
    expect(new Set(doc.kin.map((pair) => [...pair].sort().join())).size).toBe(doc.kin.length);
    expect(map.kin.filter(({ from, to }) => map.themeOf.get(from) === map.themeOf.get(to))).toEqual([]);
  });
  it('再学一次：先学的在前面，不和要先会的、别的关系重复', () => {
    expect(map.again).toHaveLength(doc.again.length);
    const order = (id: string) => bookOrder(graph.byId.get(id)!.book);
    expect(map.again.filter(({ from, to }) => order(from) >= order(to))).toEqual([]);
    const both = [...doc.kin, ...doc.again].map((pair) => [...pair].sort().join());
    expect(new Set(both).size).toBe(both.length);
  });
  it('认名字用的词，主题都写对了', () => {
    expect(doc.words.map(([name]) => name).filter((name) => !names.includes(name))).toEqual([]);
    expect(names.filter((name) => !doc.words.some(([one]) => one === name))).toEqual([]);
  });
});

describe('家长加的、改的', () => {
  const added = (id: string, title: string, more: Partial<NodeDoc> = {}): Layer[number] => ({ id, fields: { title, book: { grade: 3, term: 1 }, ...more } });
  const before = layoutOf('math');
  /** 相对“分数”这个主题名在哪：整张图变大时，左上角会往外挪 */
  const from = (map: StarMapLayout, id: string) => {
    const [star, base] = [map.stars.get(id)!, map.themes.find(({ name }) => name === '分数')!.at];
    return [star.x - base.x, star.y - base.y];
  };

  it('按名字归到一团，放在空位上，别的一颗都不挪', () => {
    const layer = [added('x1', '繁分数'), added('x2', '繁分数的化简', { requires: ['x1'] }), added('x3', '分数裂项'), added('x4', '小数的历史')];
    const [graph, map] = [graphOf('math', layer), layoutOf('math', layer)];
    expect(['x1', 'x2', 'x3', 'x4'].map((id) => map.themeOf.get(id)!.name)).toEqual(['分数', '分数', '分数', '小数']);
    check(graph, map);
    for (const id of before.stars.keys()) expect(from(map, id)).toEqual(from(before, id));
  });
  it('名字看不出来的跟着要先会的，再看不出来的看单元，都不行就放“其他”', () => {
    const layer = [added('y1', '神秘的一课', { requires: ['frac3'] }), added('y2', '神奇的一课', { book: { grade: 3, term: 1, unit: '分数' } }), added('y3', '奇怪的一课'), added('y4', '奇妙的一课')];
    const [graph, map] = [graphOf('math', layer), layoutOf('math', layer)];
    expect(['y1', 'y2', 'y3', 'y4'].map((id) => map.themeOf.get(id)!.name)).toEqual(['分数', '分数', OTHER_THEME, OTHER_THEME]);
    expect(map.themes.at(-1)!.name).toBe(OTHER_THEME);
    check(graph, map);
    for (const id of before.stars.keys()) expect(from(map, id)).toEqual(from(before, id));
  });
  it('百分数不算分数，乘法里讲分数的算分数', () => {
    const map = layoutOf('math', [added('p', '百分数的故事'), added('q', '分数的乘法')]);
    expect(map.themeOf.get('p')!.name).toBe('百分数');
    expect(map.themeOf.get('q')!.name).toBe('分数');
  });
  it('藏起来一颗，别的不挪', () => {
    const map = layoutOf('math', [{ id: 'gcd', fields: {}, hidden: true }]);
    for (const id of map.stars.keys()) expect(from(map, id)).toEqual(from(before, id));
  });
  it('一颗都没有也画得出', () => expect(layoutStarMap(buildGraph([], []), THEMES.math, { themes: {}, stars: {} }).stars.size).toBe(0));
  it('全是自己加的 200 颗也很快排好', () => {
    const many = Array.from({ length: 200 }, (_, i): NodeDoc => ({
      id: `n${i}`, title: `${['分数', '小数', '乘法', '平时'][i % 4]}第${i}课`, book: { grade: 1 + Math.floor(i / 34), term: 1 }, requires: i > 3 ? [`n${i - 4}`] : [],
      summary: '', example: '', keyPoints: [], quizzes: [],
    }));
    const graph = buildGraph(many, []);
    const start = performance.now();
    const map = layoutStarMap(graph, THEMES.math, { themes: {}, stars: {} });
    expect(performance.now() - start).toBeLessThan(500);
    check(graph, map);
  });
});

describe('名字', () => {
  it('长名字折成两行，不拆开数字，标点不放在行首', () => {
    expect(foldLabel('分数的意义')).toEqual(['分数的意义']);
    expect(foldLabel('已知一个数的百分之几求这个数')).toEqual(['已知一个数的', '百分之几求这个数']);
    expect(foldLabel('两位数减一位数、整十数')).toEqual(['两位数减一位数、', '整十数']);
    expect(foldLabel('10000以内数的认识和加减').map((line) => line.length)).toEqual([9, 5]);
  });
  it('估宽度：汉字 15，字母数字 9', () => expect(labelWidth('3的倍数')).toBe(54));
});
