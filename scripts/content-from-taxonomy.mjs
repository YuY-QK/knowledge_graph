// 用 cn-math-taxonomy 的小学数学生成自带的知识点、题目和题图。
// 用法：node scripts/content-from-taxonomy.mjs <项目的 data 目录>
// 只读它的 JSON，不运行它的代码。自动题型和“动手看看”是我们自己配的，沿用 nodes.json 里现有的。
import { readFileSync, writeFileSync } from 'node:fs';
import { ownProblem, tidyFractions } from '../packages/templates/src/index.ts';
import { cleanFigure } from './clean-figure.mjs';

const data = process.argv[2];
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const ours = (name) => new URL(`../packages/content/${name}`, import.meta.url);
const list = (value, key) => (Array.isArray(value) ? value : value[key]);
const short = (id) => id.replace('cnm_', '');
const topics = list(json(`${data}/topics.json`), 'topics').filter(({ id }) => id.startsWith('cnm_p')).map((topic) => ({ ...topic, id: short(topic.id) }));
const links = list(json(`${data}/dependencies.json`), 'dependencies').map((link) => ({ ...link, from: short(link.prerequisiteId), to: short(link.topicId) }));
const questions = list(json(`${data}/questions.json`), 'questions').filter(({ topicId }) => topicId.startsWith('cnm_p'));
const current = new Map(json(ours('nodes.json')).map((node) => [node.id, node]));

/** 以前就有的知识点沿用原来的编号，孩子的进度才接得上 */
const IDS = {
  p008: 'count10', p004: 'split10', p010: 'add10', p016: 'teens', p020: 'add9', p021: 'add876', p251: 'add5432', p023: 'shape2d', p025: 'sub9', p026: 'sub876', p027: 'sub5432', p028: 'num100', p029: 'order100',
  p036: 'money', p030: 'tens', p031: 'add2d', p032: 'sub2d', p033: 'addcol', p034: 'subcol', p035: 'relation', p039: 'mult', p264: 'share', p079: 'frac3', p080: 'fadd3', p132: 'dmulint', p133: 'dmul', p135: 'dmulround',
  p136: 'pair', p137: 'ddivint', p138: 'ddiv', p140: 'chance', p142: 'letter', p145: 'eq1', p146: 'eqword', p147: 'para', p148: 'tri', p149: 'trap', p150: 'compo', p151: 'tree', p153: 'factor', p159: 'lcm', p158: 'gcd',
  p165: 'fmean', p166: 'fprop', p167: 'fbasic', p168: 'reduce', p172: 'common', p243: 'fsame', p173: 'fdiff', p174: 'fmix',
};
/** 换成更清楚、不重复的名字 */
const RENAME = {
  p028: '100以内数的认识', p029: '数的顺序和比大小', p030: '整十数加、减整十数', p031: '两位数加一位数、整十数', p032: '两位数减一位数、整十数', p033: '两位数加两位数', p034: '两位数减两位数',
  p080: '简单的分数加减法', p138: '除数是小数的除法', p145: '解方程', p146: '列方程解决问题', p136: '用数对表示位置',
  p243: '同分母分数加减法', p173: '异分母分数加减法', p174: '分数加减混合运算',
  p270: '整千、整百数的加减', p071: '三位数加三位数', p072: '三位数减三位数', p275: '口算多位数乘一位数', p074: '笔算多位数乘一位数', p282: '口算除数是一位数的除法', p083: '笔算除数是一位数的除法',
  p205: '求比另一个数多百分之几', p297: '100以内加减法综合', p296: '20以内进位加法综合', p298: '表内乘除法综合',
};

/** 全角符号换成应用里的写法：5 − 2 = 3；负号紧挨着数 */
function tidy(text) {
  let out = String(text).replace(/「/g, '“').replace(/」/g, '”').replace(/-(?=\d)/g, '－').replace(/\+/g, '＋').replace(/=/g, '＝');
  out = out.replace(/\s*([＋－])\s*/g, (all, sign, at) => {
    const before = out.slice(0, at).trimEnd().slice(-1);
    const mark = sign === '＋' ? '+' : '−';
    // 前面是“记作”“到”、括号或逗号的，是正负号
    return !before || /[从到温作(（，、：]/.test(before) ? `${/[从到温作]/.test(before) ? ' ' : ''}${mark}` : ` ${mark} `;
  });
  out = out.replace(/\s*([×÷＝＞＜≈])\s*/g, (_, sign) => ` ${{ '＝': '=', '＞': '>', '＜': '<' }[sign] ?? sign} `).replace(/ {2,}/g, ' ').replace(/ ([，。；？）])/g, '$1').replace(/） (?=[×÷+−=])/g, '）');
  return out.replace(/圆周率按 (?=314\/100)/g, '圆周率取 ').replace(/314\/100/g, '3.14').trim();
}
const nice = (text) => tidyFractions(tidy(text));
/** 去掉给编者看的话 */
const clean = (text) => nice(text.split('。').filter((part) => !/待核|暂挂|新版教材|旧版|对应复习与关联/.test(part)).join('。').replace(/。?$/, '。'));

const titleOf = (topic) => RENAME[topic.id] ?? topic.name.replace(/(\d) 以内/g, '$1以内');
const idOf = (id) => IDS[id] ?? id;
const byId = new Map(topics.map((topic) => [topic.id, topic]));

// 前置：只留必须先会的，没有时用“最好先会”的；经别的前置也能到的不重复连
const needs = new Map(topics.map(({ id }) => {
  const own = links.filter((link) => link.to === id && byId.has(link.from));
  const hard = own.filter((link) => link.strength === 'hard');
  return [id, (hard.length ? hard : own).map((link) => link.from)];
}));
const reach = (from, seen = new Set()) => {
  for (const next of needs.get(from)) if (!seen.has(next)) reach(next, seen.add(next));
  return seen;
};
const lean = (id) => needs.get(id).filter((one) => !needs.get(id).some((other) => other !== one && reach(other).has(one)));

// 先后：按单元；综合与实践放在它用到的单元后面；
const bookKey = (topic) => topic.grade * 2 + (topic.semester === '上' ? 0 : 1);
const unitNumber = (topic) => Number(/第(\d+)单元/.exec(topic.chapter)?.[1] ?? 0);
const sameBook = (topic) => needs.get(topic.id).map((id) => byId.get(id)).filter((one) => bookKey(one) === bookKey(topic));
// 这一册里没有用到什么的，放在复习前面，不然成了一开学就要学的
const reviewUnit = new Map(topics.filter((topic) => topic.chapter.includes('复习与关联')).map((topic) => [bookKey(topic), unitNumber(topic)]));
const unitPlace = new Map();
// 一个“综合与实践”里的几个知识点放在一起，跟着最靠后的那个
for (const topic of topics) {
  const used = Math.max(0, ...sameBook(topic).map(unitNumber));
  const own = unitNumber(topic) || (used ? used + 0.5 : (reviewUnit.get(bookKey(topic)) ?? 99) - 0.5);
  unitPlace.set(topic.chapter, Math.max(own, unitPlace.get(topic.chapter) ?? 0));
}
const chapters = [...unitPlace.keys()];
const blocks = [...chapters].sort((a, b) => {
  const [one, two] = [a, b].map((chapter) => topics.find((topic) => topic.chapter === chapter));
  return bookKey(one) - bookKey(two) || unitPlace.get(a) - unitPlace.get(b) || chapters.indexOf(a) - chapters.indexOf(b);
});
// 单元里按原来的先后，前置总在前面
const sorted = blocks.flatMap((chapter) => {
  const rest = topics.filter((topic) => topic.chapter === chapter);
  const unit = [];
  while (rest.length) {
    const at = rest.findIndex((topic) => ![...reach(topic.id)].some((id) => rest.some((other) => other.id === id)));
    unit.push(...rest.splice(at, 1));
  }
  return unit;
});

const TWO = /(?:先写商，再写余数。?，?(?:（?用逗号隔开）?)?。?)/;
const FIXED = {
  cnm_p268_q3: ['每份 6 个，还剩 48 个', (prompt) => prompt.replace('（依次作答，用逗号隔开）', '')],
  // 原题没说往哪边折：同一个方向折两次是 3 条折痕
  cnm_p281_q3: ['2', () => '把一张正方形纸先上下对折，再左右对折（每次都对齐）。展开后一共有几条折痕？'],
};
/** 图画得不对，或者字叠在一起看不清的；题目不看图也能做 */
const NO_FIGURE = ['p061-0', 'p099-2', 'p152-3', 'p171-2', 'p171-3', 'p202-2', 'p228-3', 'p235-3', 'p237-2', 'p237-3'];
/** 放大和缩小的比，人教版写成“新的 : 原来的”，原题写反了 */
const turnRatio = (text) => text.replace(/\b(\d+):(\d+)(?=<| (?:放大|缩小))/g, '$2:$1');
const problems = [];
const figures = {};

function convert(q, key) {
  const choices = q.choices ?? [];
  let { prompt } = q;
  let answer = String(q.answer);
  let wrong = [];
  const own = {};
  if (q.type === 'choice') {
    const textOf = (choice) => tidy(choice.text ?? choice.label ?? '');
    const right = choices.find((choice) => choice.key === q.answer);
    const others = choices.filter((choice) => choice !== right);
    [answer, wrong] = [textOf(right), others.map(textOf)];
    if (choices.some((choice) => choice.figure)) {
      // 选项是图：先正确的，再错误的，和 answer、wrong 对应
      own.figures = [right, ...others].map((choice, i) => {
        figures[`${key}-${i}`] = cleanFigure(choice.figure);
        return `${key}-${i}`;
      });
    }
  } else if (TWO.test(prompt)) {
    const [quotient, rest] = answer.split(/[，,]/);
    prompt = prompt.replace(TWO, '商是几，余数是几？');
    answer = `商 ${quotient}，余 ${rest}`;
  } else if (FIXED[q.id]) {
    prompt = FIXED[q.id][1](prompt);
    answer = FIXED[q.id][0];
  }
  if (key.startsWith('p249-')) prompt = turnRatio(prompt);
  // 有几道配的是装饰照片，题目不看它也能做，不收
  if (q.figure?.startsWith('<svg') && !NO_FIGURE.includes(key)) {
    figures[key] = cleanFigure(key.startsWith('p249-') ? turnRatio(q.figure) : q.figure);
    own.figure = key;
  }
  const result = { prompt: nice(prompt), answer: nice(answer), wrong: wrong.map(tidyFractions), ...(q.explanation && { hint: nice(q.explanation) }), ...(q.type !== 'choice' && { fill: true }), ...own };
  const problem = ownProblem(result);
  if (problem) problems.push(`${q.id} ${prompt} → ${answer}：${problem}`);
  return result;
}

const given = {};
const nodes = sorted.map((topic) => {
  const id = idOf(topic.id);
  const own = questions.filter(({ topicId }) => short(topicId) === topic.id);
  // 一道基础题当例题，连做法一起给孩子看，不再出现在练习里
  const shown = own.find((q) => q.prompt === topic.diagnostic_question.question) ?? own[0];
  const example = convert(shown, `${id}-0`);
  // 选项是图的，例题只放正确的那张
  const picture = example.figure ?? example.figures?.[0];
  for (const extra of example.figures?.slice(1) ?? []) delete figures[extra];
  given[id] = own.filter((q) => q !== shown).map((q, i) => ({ id: `${id}-${i + 1}`, ...convert(q, `${id}-${i + 1}`) }));
  const { visual: _, ...kept } = current.get(id) ?? {};
  const solved = example.hint ?? '';
  return {
    id,
    title: titleOf(topic),
    book: { grade: topic.grade, term: topic.semester === '上' ? 1 : 2, unit: topic.chapter.replace(/^\S+册 /, '') },
    requires: lean(topic.id).map(idOf),
    summary: clean(topic.description),
    example: `${example.prompt}\n答案：${example.answer}${solved && `\n${solved}`}`,
    ...(picture && { exampleFigure: picture }),
    keyPoints: topic.mastery_criteria.map(nice),
    ...(kept.lab && { lab: kept.lab }),
    quizzes: kept.quizzes ?? [],
  };
});

const lines = (value) => `[\n${value.map((one) => JSON.stringify(one)).join(',\n')}\n]\n`;
const table = (value) => `{\n${Object.entries(value).map(([key, one]) => `${JSON.stringify(key)}: ${JSON.stringify(one)}`).join(',\n')}\n}\n`;
writeFileSync(ours('nodes.json'), lines(nodes));
writeFileSync(ours('questions.json'), table(given));
writeFileSync(ours('figures.json'), table(figures));
for (const problem of problems) console.error(problem);
console.log(`${nodes.length} 个知识点，${Object.values(given).flat().length} 道练习，${nodes.length} 道例题，${Object.keys(figures).length} 张图，${problems.length} 个问题`);
process.exitCode = problems.length ? 1 : 0;
