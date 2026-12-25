// 把 more-rules.mjs 里的题写进 packages/content/more.json，按知识点分。
// 运行：node --experimental-strip-types scripts/more-questions.mjs [--show]
import { readFileSync, writeFileSync } from 'node:fs';
import { MORE } from './more-rules.mjs';
import { moreProblems } from './more-check.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../packages/content/${name}`, import.meta.url), 'utf8'));
const questions = json('questions.json');
const more = Object.fromEntries(Object.entries(MORE).map(([node, groups]) => [node, Object.entries(groups).flatMap(([group, list]) => list.map((one, i) => ({ id: `${node}-${group}${i + 1}`, ...one })))]));

const problems = moreProblems(questions, more);
for (const one of problems) console.error(one);
if (process.argv.includes('--show')) {
  for (const list of Object.values(more)) for (const { id, prompt, answer, wrong, hint } of list) console.log(`${id} ${prompt} → ${answer}${wrong.length ? ` ✗ ${wrong.join('；')}` : ''} ‹${hint}›`);
} else if (!problems.length) {
  writeFileSync(new URL('../packages/content/more.json', import.meta.url), `${JSON.stringify(more, null, 1)}\n`);
  console.log(`${Object.keys(more).length} 个知识点多备了 ${Object.values(more).flat().length} 道题`);
}
process.exitCode = problems.length ? 1 : 0;
