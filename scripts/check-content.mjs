// 检查预置知识点资料：填写完整、前置合理、题型和插图参数正确，
// 并且每个题型随机出 200 道，用独立的算法验算答案。
// 直接引用 TypeScript 源码，Node 22 要带 --experimental-strip-types 运行。
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ancestors, buildGraph } from '../packages/core/src/index.ts';
import { quizTemplates, validate, visualTemplates } from '../packages/templates/src/index.ts';
import { verifyQuestion } from './verify-question.mjs';

const ROUNDS = 200;
const json = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const LABS = json('packages/content/labs.json');

/** 固定种子的随机数（mulberry32），出错时能重现 */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const text = (value) => typeof value === 'string' && value.trim() !== '';

function fieldProblems(node) {
  const bad = [];
  if (!text(node.id)) bad.push('id');
  for (const key of ['title', 'summary', 'example']) if (!text(node[key])) bad.push(key);
  if (!Number.isInteger(node.book?.grade) || node.book.grade < 1 || node.book.grade > 9 || ![1, 2].includes(node.book.term)) bad.push('book');
  if (!Array.isArray(node.requires) || !node.requires.every(text)) bad.push('requires');
  if (!Array.isArray(node.keyPoints) || !node.keyPoints.length || !node.keyPoints.every(text)) bad.push('keyPoints');
  if (!Array.isArray(node.quizzes) || !node.quizzes.length) bad.push('quizzes');
  return bad;
}

/** 返回问题列表，空的表示通过 */
export function checkContent(nodes) {
  const problems = [];
  for (const node of nodes) {
    for (const key of fieldProblems(node)) problems.push(`${node.id}：${key} 没填或格式不对`);
  }
  if (problems.length) return problems;

  const ids = new Set();
  for (const { id } of nodes) {
    if (ids.has(id)) problems.push(`${id}：编号重复`);
    ids.add(id);
  }
  const graph = buildGraph(nodes, []);
  const why = { missing: '不存在', later: '比自己学得晚', cycle: '绕成了圈' };
  for (const issue of graph.issues) problems.push(`${issue.node}：前置 ${issue.requires} ${why[issue.kind]}`);

  for (const node of nodes) {
    const report = (message) => problems.push(`${node.id}：${message}`);
    if (node.visual) {
      const { type, ...params } = node.visual;
      const template = visualTemplates.get(type);
      const result = template ? validate(template, params) : { ok: false, message: `没有插图 ${type}` };
      if (!result.ok) report(`插图 ${result.message}`);
    }
    if (node.lab !== undefined && !LABS.some(({ id }) => id === node.lab)) report(`没有互动页面 ${node.lab}`);
    const before = ancestors(graph, node.id);
    node.quizzes.forEach((quiz, index) => {
      const template = quizTemplates.get(quiz.template);
      if (!template) return report(`没有题型 ${quiz.template}`);
      for (const [mistake, { root, confusedWith }] of Object.entries(quiz.mistakes ?? {})) {
        if (!template.mistakes.some((m) => m.id === mistake)) report(`题型 ${template.id} 没有错误 ${mistake}`);
        if (root !== undefined && !before.has(root)) report(`错误 ${mistake} 的根源 ${root} 不在前置链上`);
        if (confusedWith !== undefined && (!ids.has(confusedWith) || confusedWith === node.id)) {
          report(`错误 ${mistake} 的易混知识点 ${confusedWith} 不存在或是自己`);
        }
      }
      const result = validate(template, quiz.params);
      if (!result.ok) return report(`题型 ${template.id}：${result.message}`);
      const random = seeded(index + 1);
      for (let i = 0; i < ROUNDS; i++) {
        const question = template.generate(result.params, random);
        const problem =
          verifyQuestion(question) ??
          (question.visual && !drawable(question.visual) ? '题目里的插图参数不对' : null) ??
          (question.options.some((o) => o.mistake && !template.mistakes.some((m) => m.id === o.mistake)) ? '用了没定义的错误编号' : null);
        if (problem) return report(`题型 ${template.id} 第 ${i + 1} 道：${problem}（${question.prompt}）`);
      }
    });
  }
  return problems;
}

/** 互动页面的目录：编号和名字不重复，册别对，文件都在 */
export function checkLabs(labs, exists) {
  const problems = [];
  labs.forEach(({ id, title, book }, i) => {
    if (!text(id) || !text(title) || !Number.isInteger(book?.grade) || ![1, 2].includes(book.term)) problems.push(`互动页面 ${id}：没填全`);
    if (labs.findIndex((other) => other.id === id || other.title === title) !== i) problems.push(`互动页面 ${id}：编号或名字重复`);
    if (!exists(id)) problems.push(`互动页面 ${id}：没有这一页的文件`);
  });
  return problems;
}

function drawable({ type, ...params }) {
  const template = visualTemplates.get(type);
  return Boolean(template) && validate(template, params).ok;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const nodes = json('packages/content/nodes.json');
  const problems = [...checkContent(nodes), ...checkLabs(LABS, (id) => existsSync(new URL(`../apps/web/labs/pages/${id}.html`, import.meta.url)))];
  for (const problem of problems) console.error(problem);
  console.log(problems.length ? `内容检查发现 ${problems.length} 个问题` : `内容检查通过：${nodes.length} 个知识点，${LABS.length} 个互动页面`);
  process.exitCode = problems.length ? 1 : 0;
}
