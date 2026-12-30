// 算星图上每颗星摆在哪，写进 packages/content/star-map.json。
// 平时：已经有位置的一颗都不动，只给新加的知识点找空位。
//   node --experimental-strip-types scripts/star-map.mjs
// 整科重新摆（孩子记住的位置会变，要先问用户）：
//   node --experimental-strip-types scripts/star-map.mjs --fresh math
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { buildGraph, placeStars, shiftBox, sortHomes, starBox, subjectGraph, themeBox } from '../packages/core/src/index.ts';

const at = (name) => new URL(`../packages/content/${name}`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(at(name), 'utf8'));
const OUT = 'star-map.json';
const THEMES = read('themes.json');
const graph = buildGraph([...read('nodes.json'), ...read('science/nodes.json'), ...read('english/nodes.json'), ...read('chinese/nodes.json')], []);
const old = existsSync(at(OUT)) ? read(OUT) : {};
const flag = process.argv.indexOf('--fresh');
const fresh = flag < 0 ? [] : process.argv.slice(flag + 1);

/** 固定种子：同样的内容算出来一样 */
let seed = 20261227;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (count) => Math.floor(random() * count);

const meets = (a, b, gapX, gapY = gapX) => {
  const x = Math.min(a.right, b.right) - Math.max(a.left, b.left) + gapX;
  const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + gapY;
  return x > 0 && y > 0 ? Math.min(x, y) : 0;
};
const side = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const crosses = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
/** 线段穿过方框没有 */
const through = (a, b, left, right, top, bottom) => {
  if ((a.x < left && b.x < left) || (a.x > right && b.x > right) || (a.y < top && b.y < top) || (a.y > bottom && b.y > bottom)) return false;
  if ((a.x >= left && a.x <= right && a.y >= top && a.y <= bottom) || (b.x >= left && b.x <= right && b.y >= top && b.y <= bottom)) return true;
  // 四个角都在线的同一边，就没穿过
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const one = dx * (top - a.y) - dy * (left - a.x) > 0;
  return one !== dx * (top - a.y) - dy * (right - a.x) > 0 || one !== dx * (bottom - a.y) - dy * (left - a.x) > 0 || one !== dx * (bottom - a.y) - dy * (right - a.x) > 0;
};

/**
 * 退火。every 是全部能动的；shift 挑一两个动一动，返回动了谁、怎么改回去。
 * part 只算和动过的那几个有关的那部分，不用每次全部重算
 */
function anneal({ every, part, shift }, steps, hot, cold) {
  let gap = 0;
  let best = 0;
  let kept = every.map(({ x, y }) => [x, y]);
  for (let i = 0; i < steps; i++) {
    const heat = 1 - i / steps;
    const { moved, go, undo } = shift(heat);
    const before = part(moved);
    go();
    const change = part(moved) - before;
    if (change <= 0 || random() < Math.exp(-change / (cold + (hot - cold) * heat * heat))) {
      gap += change;
      if (gap < best - 1e-6) {
        best = gap;
        kept = every.map(({ x, y }) => [x, y]);
      }
    } else undo();
  }
  every.forEach((one, i) => ([one.x, one.y] = kept[i]));
}

/** 随便挑一个挪一挪，偶尔两个对换。开头挪得远，后来越挪越近 */
const shifter = (all, near, far, swap) => (heat) => {
  const one = all[pick(all.length)];
  const [x, y] = [one.x, one.y];
  const other = all[pick(all.length)];
  if (other !== one && random() < swap) {
    const [ox, oy] = [other.x, other.y];
    return {
      moved: [one, other],
      go: () => ([one.x, one.y, other.x, other.y] = [ox, oy, x, y]),
      undo: () => ([one.x, one.y, other.x, other.y] = [x, y, ox, oy]),
    };
  }
  const reach = near + far * heat * heat;
  const [nx, ny] = [Math.round(x + (random() - 0.5) * 2 * reach), Math.round(y + (random() - 0.5) * 2 * reach)];
  return { moved: [one], go: () => ([one.x, one.y] = [nx, ny]), undo: () => ([one.x, one.y] = [x, y]) };
};

/** 摆一团：名字在中间，星星一层层往外；线短、不交叉、不压着名字。返回摆得多好，越小越好 */
function arrange({ stars, edges, hub }, steps, hot) {
  /** 大约多大一个圆放得下 */
  const round = 60 + 62 * Math.sqrt(stars.length);
  const balance = Math.min(stars.length, 14) / 3;
  const touched = new Map(stars.map((star) => [star, edges.filter(({ a, b }) => a === star || b === star)]));
  const box = (star) => ({ left: star.x + star.own.left, right: star.x + star.own.right, top: star.y + star.own.top, bottom: star.y + star.own.bottom });
  const pressed = ({ a, b }, star) => {
    // 自己两头的星只管名字那一截
    const { own, x, y } = star;
    const mine = star === a || star === b;
    return through(a, b, x + own.left, x + own.right, y + (mine ? 32 : own.top), y + own.bottom) ? (mine ? 4 : 16) : 0;
  };
  const part = (moved) => {
    let sum = 0;
    const lines = moved.length === 1 ? touched.get(moved[0]) : [...new Set(moved.flatMap((star) => touched.get(star)))];
    for (const star of moved) {
      const own = box(star);
      const over = meets(own, hub, 14, 6);
      if (over) sum += 40 + over;
      for (const other of stars) {
        if (other === star || (other === moved[0] && star !== moved[0])) continue;
        const deep = meets(own, box(other), 12, 10);
        if (deep) sum += 40 + deep;
      }
      // 整团收成圆的：越靠外越往里拉
      sum += 3.2 * (Math.hypot(star.x * 0.94, star.y * 1.06) / round) ** 3;
      // 和别的团有关系的，放在靠那边
      if (star.pull) sum += (1 - (star.x * star.pull.x + star.y * star.pull.y) / (Math.hypot(star.x, star.y) || 1)) * star.pull.weight;
      for (const edge of edges) if (!lines.includes(edge)) sum += pressed(edge, star);
    }
    lines.forEach((edge, i) => {
      const { a, b, light } = edge;
      const long = Math.max(0, Math.hypot(a.x - b.x, a.y - b.y) - 100) / 60;
      sum += (light ? 0.35 : 1) * (long * long + long);
      if (a.own) {
        // 后学的在外面
        const inward = Math.hypot(a.x, a.y) + 20 - Math.hypot(b.x, b.y);
        if (inward > 0) sum += (inward / 40) * (light ? 0.3 : 0.8);
        if (through(a, b, hub.left, hub.right, hub.top, hub.bottom)) sum += 14;
      }
      for (const star of stars) sum += pressed(edge, star);
      for (const other of edges) {
        const place = lines.indexOf(other);
        if (place >= 0 && place <= i) continue;
        if (a !== other.a && a !== other.b && b !== other.a && b !== other.b && crosses(a, b, other.a, other.b)) sum += 22;
      }
    });
    // 名字待在正中间：各个方向的星星一样重
    let [x, y] = [0, 0];
    for (const star of stars) {
      x += star.x;
      y += star.y;
    }
    return sum + (balance * Math.hypot(x, y)) / stars.length / 14;
  };
  anneal({ every: stars, part, shift: shifter(stars, 6, 190, 0.15) }, steps, hot, 0.15);
  return part(stars);
}

const outline = (all) => ({ left: Math.min(...all.map((b) => b.left)), right: Math.max(...all.map((b) => b.right)), top: Math.min(...all.map((b) => b.top)), bottom: Math.max(...all.map((b) => b.bottom)) });

/** 摆团和团：有关系的挨近，同一大块的挨近，整张图紧凑 */
function spread(teams, across, steps, hot) {
  const GAP = 54;
  for (const team of teams) {
    team.boxes = [team.hub, ...team.stars.map((star) => shiftBox(star.own, star))];
    team.around = outline(team.boxes);
  }
  const touched = new Map(teams.map((team) => [team, across.filter(({ a, b }) => a.team === team || b.team === team)]));
  const overlap = (a, b) => {
    const apart = { x: b.x - a.x, y: b.y - a.y };
    const whole = shiftBox(b.around, apart);
    if (!meets(a.around, whole, GAP)) return 0;
    const near = a.boxes.filter((one) => meets(one, whole, GAP));
    let sum = 0;
    for (const one of near) for (const two of b.boxes) sum += meets(one, shiftBox(two, apart), GAP);
    return sum ? 12 + sum / 6 : 0;
  };
  const part = (moved) => {
    let sum = 0;
    for (const { a, b, weight } of new Set(moved.flatMap((team) => touched.get(team)))) sum += (weight * Math.hypot(a.team.x + a.x - b.team.x - b.x, a.team.y + a.y - b.team.y - b.y)) / 130;
    for (const team of moved) {
      for (const other of teams) {
        if (other === team || (other === moved[0] && team !== moved[0])) continue;
        sum += overlap(team, other);
        if (team.area === other.area) sum += Math.hypot(team.x - other.x, team.y - other.y) / 420;
      }
    }
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const { x, y, around } of teams) {
      left = Math.min(left, x + around.left);
      right = Math.max(right, x + around.right);
      top = Math.min(top, y + around.top);
      bottom = Math.max(bottom, y + around.bottom);
    }
    const [width, height] = [right - left, bottom - top];
    return sum + (width * height) / 42000 + (Math.max(0, height * 1.05 - width) + Math.max(0, width - height * 1.35)) / 12;
  };
  anneal({ every: teams, part, shift: shifter(teams, 10, 900, 0.25) }, steps, hot, 0.3);
}

/** 整科从头摆 */
function plan(own, doc) {
  const homes = sortHomes(own, doc);
  const teams = doc.areas.flatMap(({ themes }, area) => themes.map(({ name }) => ({ name, area, hub: themeBox(name), stars: [], edges: [], x: 0, y: 0 })));
  const teamOf = new Map(teams.map((team) => [team.name, team]));
  const starOf = new Map();
  for (const node of own.nodes) {
    const team = teamOf.get(homes.get(node.id));
    const star = { id: node.id, team, own: starBox(node.title), depth: 0, x: 0, y: 0 };
    const inside = node.requires.map((id) => starOf.get(id)).filter((other) => other.team === team);
    // 接在最后学的那个前置上；其余的线画得到就行
    const parent = inside.reduce((best, other) => (!best || other.depth > best.depth ? other : best), null);
    star.depth = parent ? parent.depth + 1 : 0;
    starOf.set(node.id, star);
    team.stars.push(star);
    team.edges.push(...(parent ? inside.map((other) => ({ a: other, b: star, light: other !== parent })) : [{ a: { x: 0, y: 0 }, b: star, light: false }]));
  }
  const across = own.nodes.flatMap((node) => node.requires.map((id) => ({ a: starOf.get(id), b: starOf.get(node.id), weight: 1 }))).filter(({ a, b }) => a.team !== b.team);
  across.push(...doc.kin.map(([a, b]) => ({ a: starOf.get(a), b: starOf.get(b), weight: 0.7 })));

  // 先各团自己摆，挑几次里最好的
  for (const team of teams) {
    let best = null;
    for (let turn = 0; turn < 2; turn++) {
      team.stars.forEach((star, i) => {
        const angle = (i / team.stars.length) * 2 * Math.PI;
        const far = 110 + star.depth * 70;
        [star.x, star.y] = [Math.cos(angle) * far, Math.sin(angle) * far];
      });
      const score = arrange(team, 9000 + team.stars.length * 2200, 26);
      if (!best || score < best.score) best = { score, spots: team.stars.map(({ x, y }) => [x, y]) };
    }
    team.stars.forEach((star, i) => ([star.x, star.y] = best.spots[i]));
    team.score = best.score;
  }
  // 再摆团和团；知道谁在哪边以后，各团里把有关系的转到那一边，再收紧一次
  teams.forEach((team, i) => ([team.x, team.y] = [Math.cos(i * 2.4) * 300 * Math.sqrt(i), Math.sin(i * 2.4) * 300 * Math.sqrt(i)]));
  spread(teams, across, 60000, 40);
  for (let turn = 0; turn < 2; turn++) {
    for (const star of starOf.values()) {
      const toward = across.flatMap(({ a, b }) => (a === star ? [b] : b === star ? [a] : [])).map((other) => ({ x: other.team.x - star.team.x, y: other.team.y - star.team.y }));
      const sum = toward.reduce((all, { x, y }) => ({ x: all.x + x / Math.hypot(x, y), y: all.y + y / Math.hypot(x, y) }), { x: 0, y: 0 });
      const size = Math.hypot(sum.x, sum.y);
      star.pull = size > 0.3 ? { x: sum.x / size, y: sum.y / size, weight: 2.2 } : null;
    }
    for (const team of teams) team.score = arrange(team, 5000 + team.stars.length * 1600, 9);
    spread(teams, across, 40000, 12);
  }
  for (const team of teams) if (team.score > 90) console.log(`  ${team.name} 摆得不太好：${team.score.toFixed(0)}`);
  const place = (x, y, team) => [Math.round(team.x + x), Math.round(team.y + y)];
  return {
    themes: Object.fromEntries(teams.map((team) => [team.name, place(0, 0, team)])),
    stars: Object.fromEntries([...starOf.values()].map(({ id, team, x, y }) => [id, place(x, y, team)])),
  };
}

/** 一科的结果 */
function settle(subject) {
  const doc = THEMES[subject];
  const own = subjectGraph(graph, subject);
  const names = new Set(doc.areas.flatMap(({ themes }) => themes.map(({ name }) => name)));
  let spots = old[subject];
  if (!spots || fresh.includes(subject) || fresh.includes('all')) {
    spots = plan(own, doc);
    console.log(`${subject}：重新摆了 ${own.nodes.length} 颗星、${names.size} 团`);
  }
  const keep = (all, ok) => Object.fromEntries(Object.entries(all).filter(([key]) => ok(key)));
  spots = { themes: keep(spots.themes, (name) => names.has(name)), stars: keep(spots.stars, (id) => own.byId.has(id)) };
  const added = own.nodes.filter(({ id }) => !spots.stars[id]).length;
  const placed = placeStars(own, doc, spots);
  if (added) console.log(`${subject}：给新加的 ${added} 颗找了位置，别的没动`);
  const flat = (all) => Object.fromEntries([...all].map(([key, { x, y }]) => [key, [x, y]]));
  return { themes: flat(placed.themes), stars: flat(placed.stars) };
}

if (!isMainThread) {
  parentPort.postMessage(settle(workerData));
  process.exit();
}
// 各科同时算
const result = Object.fromEntries(await Promise.all(Object.keys(THEMES).map((subject) => new Promise((done, fail) => {
  new Worker(new URL(import.meta.url), { workerData: subject, argv: process.argv.slice(2) }).on('message', (spots) => done([subject, spots])).on('error', fail);
}))));
const row = (all) => Object.entries(all).map(([key, [x, y]]) => `${JSON.stringify(key)}: [${x}, ${y}]`);
const lines = (all) => {
  const parts = row(all);
  const out = [];
  for (let i = 0; i < parts.length; i += 8) out.push(`      ${parts.slice(i, i + 8).join(', ')}`);
  return out.join(',\n');
};
writeFileSync(at(OUT), `{\n${Object.entries(result).map(([subject, { themes, stars }]) => `  "${subject}": {\n    "themes": {\n${lines(themes)}\n    },\n    "stars": {\n${lines(stars)}\n    }\n  }`).join(',\n')}\n}\n`);
