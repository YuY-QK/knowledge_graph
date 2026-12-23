// 把自带的固定题变成每次换数的题，写进 packages/content/varied.json。
// 大部分由 vary-question.mjs 照解析里的算式推出来，推不出或推得不对的，规则写在 vary-rules.mjs。
// 运行：node --experimental-strip-types scripts/vary-questions.mjs [--show 年级]
import { readFileSync, writeFileSync } from 'node:fs';
import { prepareVaried } from '../packages/templates/src/varied.ts';
import { seeded } from './seeded.mjs';
import { deriveFormulas } from './vary-question.mjs';
import { applyMarks, fitsOriginal, variedProblem } from './vary-check.mjs';
import { autoVars, scaleFormula, scaleText } from './vary-range.mjs';
import { RULES } from './vary-rules.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../packages/content/${name}`, import.meta.url), 'utf8'));

/** “a=10×3~9；b=2~9；a>b”：a 记成几个十，算式里都换成 10*a */
function readScale(vars) {
  const scale = {};
  const parts = vars.split('；').map((part) => part.replace(/^([a-z])=(\d+)×/, (_, letter, unit) => {
    scale[letter] = Number(unit);
    return `${letter}=`;
  }));
  return { vars: parts.map((part) => (/^[a-z]=/.test(part) ? part : scaleFormula(part, scale))).join('；'), scale };
}

/** 一道固定题变成变数题；变不了返回 { problem } */
export function vary(question, rule) {
  if (rule === false) return { problem: '不适合换数' };
  const own = typeof rule === 'string' ? { vars: rule } : (rule ?? {});
  const { marks, cases, lowest } = own;
  const derived = marks ? applyMarks(question, marks) : own.prompt && own.answer && own.hint ? {} : deriveFormulas(question);
  if (derived.problem) return { ...derived, quiet: !rule && derived.same };
  const left = marks || own.prompt ? null : constant(derived);
  if (left) return { problem: `还有没变的数：${left}` };
  const { vars, scale } = own.vars ? readScale(own.vars) : autoVars(derived);
  const text = (key) => scaleText(own[key] ?? derived[key], scale);
  const visual = own.visual && Object.fromEntries(Object.entries(own.visual).map(([key, value]) => [key, typeof value === 'string' && key !== 'type' ? scaleFormula(value, scale) : value]));
  return {
    prompt: text('prompt'), answer: text('answer'), wrong: (own.wrong ?? []).map((one) => scaleText(one, scale)), hint: text('hint'), vars,
    ...((own.fill ?? question.fill) && { fill: true }), ...(visual && { visual }), ...(cases && { cases }), ...(lowest && { lowest }),
  };
}

/** 自动推的题里不该还有写死的数，1 除外；有就要在规则里写明它就是不变的 */
function constant({ prompt, hint }) {
  const numbers = `${prompt}${hint}`.replace(/\[[^\]]*\]/g, '').match(/\d+(?:\.\d+)?/g) ?? [];
  return numbers.find((one) => one !== '1') ?? null;
}

const show = process.argv.indexOf('--show');
const grades = show > 0 ? process.argv[show + 1].split(',').map(Number) : null;
const [nodes, questions] = [json('nodes.json'), json('questions.json')];
const varied = {};
const failed = [];
for (const node of nodes) {
  if (node.quizzes.length) continue;
  for (const question of questions[node.id]) {
    const made = vary(question, RULES[question.id]);
    const { reword, extra, hint } = RULES[question.id] || {};
    const problem = made.problem ?? (reword || extra || fitsOriginal(question, made) ? variedProblem(question, made, !hint) : '代回原来的数，和原题对不上');
    if (!problem) varied[question.id] = { ...made, ...((extra || (question.figure && !made.visual)) && { extra: true }) };
    else if (RULES[question.id] !== false && !made.quiet) failed.push(`${question.id} ${problem}`);
    if (!grades?.includes(node.book.grade)) continue;
    if (made.problem) {
      if (RULES[question.id] !== false && !made.quiet) console.log(`${question.id} ✗ ${made.problem} | ${question.prompt} → ${question.answer} ‹${question.hint}›`);
      continue;
    }
    const random = seeded(7);
    const ready = prepareVaried(made);
    const samples = ready.ok ? [1, 2].map(() => ready.make(random)).map((one) => `   ${one.prompt.replace(/\n/g, ' / ')} → ${one.options.find((o) => o.correct).value} ‹${one.hint ?? ''}›`) : [];
    console.log([`${question.id}${question.figure ? '[图]' : ''}${RULES[question.id] ? '*' : ''} ${made.vars}${problem ? `  ✗✗ ${problem}` : ''}`, ...samples].join('\n'));
  }
}
if (!grades) {
  writeFileSync(new URL('../packages/content/varied.json', import.meta.url), `${JSON.stringify(varied, null, 1)}\n`);
  for (const one of failed) console.error(one);
  const fixed = nodes.filter(({ quizzes }) => !quizzes.length);
  const left = fixed.filter(({ id }) => !questions[id].some((question) => varied[question.id]));
  console.log(`${Object.keys(varied).length} 道题会换数；${fixed.length} 个只有固定题的知识点里，还有 ${left.length} 个一道也不能换：${left.map(({ id, title }) => id + title).join('、')}`);
  process.exitCode = failed.length ? 1 : 0;
}
