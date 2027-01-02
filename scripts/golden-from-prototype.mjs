// 从原型导出对照数据：同样的输入，原型算出的可见范围、状态、根源、待复习清单和进度。
// 用法：node scripts/golden-from-prototype.mjs（要能 require 到 playwright）。原型不再改，改了隔几天复习（PACE_DAYS）才要重跑。
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PACE_DAYS } from '../packages/core/src/progress.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const repo = fileURLToPath(new URL('..', import.meta.url));
const NOW = new Date(2026, 11, 22, 12).getTime();

const html = readFileSync(join(repo, 'docs/MVP_PROTOTYPE_v0.3.html'), 'utf8');
const hook = '\nconst hot = window.claude';
const ownRule = '  for (const n of NODES) if (!n.core && n.gr <= k.grade) add(n.id);\n';
const visitAll = '  for (const n of list) if (!done[n.id]) visit(n);\n';
const pace = 'const PACE = { fast: [0, 1, 2, 4, 8, 16], std: [0, 2, 4, 8, 16, 32], slow: [0, 3, 6, 12, 24, 48] };';
const fading = "    if (s.st === 'lit' && s.glow < .3) { sc += 1; why.push(`还能亮 ${s.left} 天`); }\n";
if ([hook, ownRule, visitAll, pace, fading].some((text) => html.split(text).length !== 2)) throw new Error('原型里找不到插入位置');
const exposed = html
  .replace(hook, `\nwindow.__p = { get: () => S, set: (v) => { S = v; }, CORE, nodes: () => NODES, byId: () => byId, stat, roots, reviewList, visible, rebuild, levelUp, blank };${hook}`)
  // 正式版改了规则：家长新建的和预置的一样，不再把低年级的全摊在星图上（家长会成批导入）
  .replace(ownRule, '')
  // 正式版先按册排，再看前置：同一册里的先后只由这一册没藏起来的知识点决定
  .replace(visitAll, visitAll.replace('of list', 'of [...list].sort((a, b) => !!a.off - !!b.off || a.gi - b.gi)'))
  // 正式版 2027-01-02 改的：隔的天数拉长了，快到时间的不再列给家长，会自动轮到
  .replace(pace, `const PACE = ${JSON.stringify(PACE_DAYS)};`)
  .replace(fading, '')
  .replace(/https:\/\/fonts\.googleapis\.com[^']*/, '');

const dir = mkdtempSync(join(tmpdir(), 'kg-golden-'));
const page = join(dir, 'prototype.html');
writeFileSync(page, exposed);
const browser = await chromium.launch();
try {
  const tab = await browser.newPage();
  await tab.clock.setFixedTime(NOW);
  await tab.goto(pathToFileURL(page).href);
  const cases = await tab.evaluate((now) => {
    const p = window.__p, DAY = 864e5, core = p.CORE.map((n) => n.id);
    let state = 7;
    const rnd = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
    const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = (a) => a[int(0, a.length - 1)];
    const out = [];
    for (let i = 0; i < 40; i++) {
      const S = { ...p.blank(), kids: [{ id: 'k', name: 'k', grade: int(1, 6), ord: 0 }], mode: 'k', last: 'k' };
      S.rule.pace = pick(['fast', 'std', 'slow']);
      if (i % 2) {
        for (let j = int(1, 4); j; j--) {
          const id = pick(core), n = p.CORE.find((x) => x.id === id);
          S.nodes[id] = { t: n.t, one: n.one, ex: n.ex, keys: n.keys, gr: int(1, 6), sem: int(1, 2), p: rnd() < 0.6 ? n.p : [pick(core), pick(core)].filter((x) => x !== id), qs: [], off: rnd() < 0.4 };
        }
        const patched = Object.fromEntries(Object.entries(S.nodes));
        S.nodes = patched;
        for (let j = 0; j < int(0, 2); j++) S.nodes['u' + j] = { t: '新' + j, one: '', ex: '', keys: [], gr: int(1, 6), sem: int(1, 2), p: [pick(core)], qs: [], off: false };
      }
      const prog = (S.prog.k = {});
      for (const id of core) if (rnd() < 0.7) prog[id] = { learned: rnd() < 0.9, level: int(0, 5), last: now - Math.floor(rnd() * 50 * DAY) };
      for (let j = int(0, 5); j; j--) S.mis.push({ id: 'm' + j, kid: 'k', node: pick(core), src: 'hw', text: '', at: now, done: rnd() < 0.2, root: rnd() < 0.5 ? pick(core) : null });
      p.set(S); p.rebuild();
      const input = JSON.parse(JSON.stringify({ grade: S.kids[0].grade, pace: S.rule.pace, nodes: S.nodes, progress: prog, mistakes: S.mis }));
      const visible = p.visible('k');
      out.push({
        input,
        order: p.nodes().map((n) => n.id),
        requires: Object.fromEntries(Object.values(p.byId()).map((n) => [n.id, n.p])),
        visible,
        stars: Object.fromEntries(visible.map((id) => { const s = p.stat('k', id); return [id, [s.st, s.left ?? s.over ?? null, s.err]]; })),
        roots: Object.fromEntries(visible.map((id) => [id, p.roots('k', id).map((r) => [r.id, r.score, r.path])])),
        review: p.reviewList('k').map((r) => [r.id, Math.round(r.sc * 1e6) / 1e6, r.why.length]),
      });
    }
    return out;
  }, NOW);
  const file = join(repo, 'packages/core/test/fixtures/prototype.json');
  const core = await tab.evaluate(() => window.__p.CORE.map(({ id, t, g, p }) => ({ id, t, g, p })));
  writeFileSync(file, `${JSON.stringify({ now: NOW, core, cases })}\n`);
  console.log(`写好 ${cases.length} 组对照数据`);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
