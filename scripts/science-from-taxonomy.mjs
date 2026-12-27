// 用 cn-math-taxonomy 的小学科学（教科版）生成自带的科学知识点、题目和题图。
// 用法：node --experimental-strip-types scripts/science-from-taxonomy.mjs <项目的 data 目录>
// 只读它的 JSON，不运行它的代码。“做”这一步配哪个仿真实验是我们自己配的，写在 packages/content/science/labs.json。
import { readFileSync, writeFileSync } from 'node:fs';
import { ownProblem } from '../packages/templates/src/index.ts';
import { cleanFigure } from './clean-figure.mjs';

const data = process.argv[2];
if (!data) throw new Error('用法：node --experimental-strip-types scripts/science-from-taxonomy.mjs <cn-math-taxonomy 的 data 目录>');
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const ours = (name) => new URL(`../packages/content/science/${name}`, import.meta.url);
const list = (value, key) => (Array.isArray(value) ? value : value[key]);

/** 原项目的 cns_p001 在这里叫 sci-p001，和数学的编号分开。发布以后不改 */
const idOf = (id) => id.replace(/^cns_/, 'sci-');
// 只要小学（一到六年级）；topics.json 里的先后就是教科版目录里课的先后
const topics = list(json(`${data}/topics.json`), 'topics').filter((topic) => topic.subject === 'science' && topic.id.startsWith('cns_p') && topic.grade <= 6);
const known = new Set(topics.map(({ id }) => id));
const links = list(json(`${data}/dependencies.json`), 'dependencies').filter((link) => known.has(link.topicId) && known.has(link.prerequisiteId));
const questions = list(json(`${data}/questions.json`), 'questions').filter(({ topicId }) => known.has(topicId));

/** 换成应用里的引号；去掉多余的空白 */
const tidy = (text) => String(text).replace(/「/g, '“').replace(/」/g, '”').replace(/\s+/g, ' ').trim();
/** 去掉给编者看的话 */
const clean = (text) => tidy(text).replace(/官方目录[^。]*。/g, '');

// 前置：只留必须先会的，没有时用“最好先会”的（多半是同一单元的上一课）；经别的前置也能到的不重复连
const needs = new Map(topics.map(({ id }) => {
  const own = links.filter((link) => link.topicId === id);
  const hard = own.filter((link) => link.strength === 'hard');
  return [id, (hard.length ? hard : own).map((link) => link.prerequisiteId)];
}));
const reach = (from, seen = new Set()) => {
  for (const next of needs.get(from)) if (!seen.has(next)) reach(next, seen.add(next));
  return seen;
};
const lean = (id) => needs.get(id).filter((one) => !needs.get(id).some((other) => other !== one && reach(other).has(one)));

// 先后：先按册、再按单元，单元里按原项目的顺序。前置要在前面，不然星图上线会往回连
const bookKey = (topic) => topic.grade * 2 + (topic.semester === '上' ? 0 : 1);
const unitNumber = (topic) => Number(/第(\d+)单元/.exec(topic.chapter)?.[1] ?? 0);
const sorted = topics.map((topic, at) => ({ topic, at })).sort((a, b) => bookKey(a.topic) - bookKey(b.topic) || unitNumber(a.topic) - unitNumber(b.topic) || a.at - b.at).map(({ topic }) => topic);
const position = new Map(sorted.map(({ id }, i) => [id, i]));
const problems = [];
for (const topic of sorted) {
  for (const need of lean(topic.id)) if (position.get(need) > position.get(topic.id)) problems.push(`${topic.id}：前置 ${need} 排在它后面`);
}

const figures = {};
function convert(q, key) {
  if (q.type !== 'choice') throw new Error(`${q.id}：只认选择题`);
  const right = q.choices.find((choice) => choice.key === q.answer);
  const others = q.choices.filter((choice) => choice !== right);
  const result = {
    prompt: tidy(q.prompt), answer: tidy(right.text), wrong: others.map((choice) => tidy(choice.text)),
    ...(q.explanation && { hint: tidy(q.explanation) }),
  };
  if (q.figure?.startsWith('<svg')) {
    figures[key] = cleanFigure(q.figure);
    result.figure = key;
  }
  const problem = ownProblem(result);
  if (problem) problems.push(`${q.id} ${q.prompt}：${problem}`);
  return result;
}

const given = {};
// 每个操作台写着它给哪个知识点用
const labs = new Map(json(ours('labs.json')).flatMap(({ id, parts }) => parts.map((part) => [part.node, `${id}/${part.id}`])));
const nodes = sorted.map((topic) => {
  const id = idOf(topic.id);
  const own = questions.filter(({ topicId }) => topicId === topic.id);
  // 诊断用的那道基础题当例题，连解析一起给孩子看，不再出现在练习里
  const shown = own.find((q) => q.prompt === topic.diagnostic_question.question) ?? own[0];
  const example = convert(shown, `${id}-0`);
  given[id] = own.filter((q) => q !== shown).map((q, i) => ({ id: `${id}-${i + 1}`, ...convert(q, `${id}-${i + 1}`) }));
  const lab = labs.get(id);
  labs.delete(id);
  return {
    id,
    subject: 'science',
    title: tidy(topic.name),
    book: { grade: topic.grade, term: topic.semester === '上' ? 1 : 2, unit: topic.chapter.replace(/^\S+册 /, ''), edition: '教科版' },
    requires: lean(topic.id).map(idOf),
    summary: clean(topic.description),
    example: `${example.prompt}\n答案：${example.answer}${example.hint ? `\n${example.hint}` : ''}`,
    ...(example.figure && { exampleFigure: example.figure }),
    keyPoints: topic.mastery_criteria.map(tidy),
    ...(lab && { lab }),
    quizzes: [],
  };
});
for (const id of labs.keys()) problems.push(`labs.json 里的 ${id} 不是科学知识点`);

const lines = (value) => `[\n${value.map((one) => JSON.stringify(one)).join(',\n')}\n]\n`;
const table = (value) => `{\n${Object.entries(value).map(([key, one]) => `${JSON.stringify(key)}: ${JSON.stringify(one)}`).join(',\n')}\n}\n`;
writeFileSync(ours('nodes.json'), lines(nodes));
writeFileSync(ours('questions.json'), table(given));
writeFileSync(ours('figures.json'), table(figures));
for (const problem of problems) console.error(problem);
console.log(`科学：${nodes.length} 个知识点，${Object.values(given).flat().length} 道练习，${nodes.length} 道例题，${Object.keys(figures).length} 张图，${nodes.filter((node) => node.lab).length} 个配了仿真实验，${problems.length} 个问题`);
process.exitCode = problems.length ? 1 : 0;
