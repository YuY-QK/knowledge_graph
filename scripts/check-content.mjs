// 检查自带的知识点：填写完整、前置合理、都有题，写好的题和图没有问题，题型和插图参数正确，
// 并且每个题型随机出 200 道，用独立的算法验算答案；换数的题也随机出很多道，解析里的算式另外算一遍。
// 直接引用 TypeScript 源码，Node 22 要带 --experimental-strip-types 运行。
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ancestors, buildGraph, MAX_KEYWORDS, sampleTelling, tellingKeywords, withVaried } from '../packages/core/src/index.ts';
import { charAsks, charQuestion, lineAsks, lineQuestion, phraseAsks, phraseQuestion, ownProblem, quizTemplates, sentenceAsks, sentenceQuestion, validate, visualTemplates, wordAsks, wordQuestion } from '../packages/templates/src/index.ts';
import { figureProblem } from './clean-figure.mjs';
import { seeded } from './seeded.mjs';
import { moreProblems } from './more-check.mjs';
import { variedProblem } from './vary-check.mjs';
import { verifyChinese } from './verify-chinese.mjs';
import { verifyEnglish } from './verify-english.mjs';
import { verifyQuestion } from './verify-question.mjs';
import { missingVoices, readingProblems } from './voice-texts.mjs';

const ROUNDS = 200;
const json = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const LABS = json('packages/content/labs.json');
const LAB_IDS = new Set(LABS.flatMap(({ id, parts }) => parts.map((part) => `${id}/${part.id}`)));

const text = (value) => typeof value === 'string' && value.trim() !== '';

function fieldProblems(node) {
  const bad = [];
  if (!text(node.id)) bad.push('id');
  for (const key of ['title', 'summary', 'example']) if (!text(node[key])) bad.push(key);
  if (!Number.isInteger(node.book?.grade) || node.book.grade < 1 || node.book.grade > 9 || ![1, 2].includes(node.book.term)) bad.push('book');
  if (!Array.isArray(node.requires) || !node.requires.every(text)) bad.push('requires');
  if (!Array.isArray(node.keyPoints) || !node.keyPoints.length || !node.keyPoints.every(text)) bad.push('keyPoints');
  if (!Array.isArray(node.quizzes)) bad.push('quizzes');
  return bad;
}

/** 写好的题：能做、不重复，用到的图都有而且安全；每个知识点都要有题 */
function givenProblems(nodes, questions, figures) {
  const problems = [];
  const seen = new Set();
  const used = new Set();
  const draw = (where, id) => {
    if (id === undefined) return;
    used.add(id);
    if (!Object.hasOwn(figures, id)) problems.push(`${where}：没有图 ${id}`);
  };
  for (const node of nodes) {
    draw(node.id, node.exampleFigure);
    const given = questions[node.id] ?? [];
    // 有字词、有要背的，题会自动出
    if (!given.length && !node.quizzes.length && !node.chars?.length && !node.phrases?.length && !node.recite) problems.push(`${node.id}：一道题也没有`);
    for (const question of given) {
      const problem = ownProblem(question);
      if (problem) problems.push(`${question.id}：${problem}`);
      if (seen.has(question.id)) problems.push(`${question.id}：题目编号重复`);
      seen.add(question.id);
      draw(question.id, question.figure);
      question.figures?.forEach((id) => draw(question.id, id));
      if (question.figures && question.figures.length !== question.wrong.length + 1) problems.push(`${question.id}：选项的图和选项对不上`);
    }
  }
  for (const id of Object.keys(questions)) if (!nodes.some((node) => node.id === id)) problems.push(`${id}：有题，没有这个知识点`);
  for (const [id, svg] of Object.entries(figures)) {
    const problem = figureProblem(svg);
    if (problem) problems.push(`图 ${id}：${problem}`);
    if (!used.has(id)) problems.push(`图 ${id}：没有用到`);
  }
  return problems;
}

/** 换数的题：原题都在，数怎么换都写得对 */
function variedProblems(questions, varied) {
  const byId = new Map(Object.values(questions).flat().map((question) => [question.id, question]));
  return Object.entries(varied).flatMap(([id, made]) => {
    const problem = byId.has(id) ? variedProblem(byId.get(id), made) : '换数的题找不到原题';
    return problem ? [`${id}：${problem}`] : [];
  });
}

/** 返回问题列表，空的表示通过。varied 是 questions 里能换数的那些，more 是另外多备的，labs 是能选的操作台编号 */
export function checkContent(nodes, questions = {}, figures = {}, varied = {}, more = {}, labs = LAB_IDS) {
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
  const both = Object.fromEntries([...new Set([...Object.keys(questions), ...Object.keys(more)])].map((id) => [id, [...(questions[id] ?? []), ...(more[id] ?? [])]]));
  problems.push(...givenProblems(nodes, both, figures), ...variedProblems(questions, varied), ...moreProblems(questions, more));
  const all = Object.fromEntries(Object.entries(both).map(([id, list]) => [id, withVaried(list, varied)]));
  if (new Set(Object.values(all).flat().map(({ id }) => id)).size !== Object.values(all).flat().length) problems.push('另外加的换数题，编号和别的题重复');
  const graph = buildGraph(nodes, []);
  const why = { missing: '不存在', later: '比自己学得晚', cycle: '绕成了圈', subject: '是别的学科的' };
  for (const issue of graph.issues) problems.push(`${issue.node}：前置 ${issue.requires} ${why[issue.kind]}`);

  for (const node of nodes) {
    const report = (message) => problems.push(`${node.id}：${message}`);
    if (node.visual) {
      const { type, ...params } = node.visual;
      const template = visualTemplates.get(type);
      const result = template ? validate(template, params) : { ok: false, message: `没有插图 ${type}` };
      if (!result.ok) report(`插图 ${result.message}`);
    }
    if (node.lab !== undefined && !labs.has(node.lab)) report(`没有操作台 ${node.lab}`);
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

/** 操作台的目录：编号和名字不重复，册别对。read 按编号给出那一页的内容，没有就返回 undefined */
export function checkLabs(labs, read) {
  const problems = [];
  const titles = new Set();
  labs.forEach(({ id, title, book, parts }, i) => {
    const report = (message) => problems.push(`互动页面 ${id}：${message}`);
    if (!text(id) || !text(title) || !Number.isInteger(book?.grade) || ![1, 2].includes(book.term) || !parts?.length) return report('没填全');
    if (labs.findIndex((other) => other.id === id || other.title === title) !== i) report('编号或名字重复');
    const page = read(id);
    if (page === undefined) return report('没有这一页的文件');
    for (const part of parts) {
      if (!page.includes(`aria-labelledby="${part.id}-title"`)) report(`页面里没有 ${part.id}`);
      if (!text(part.title) || titles.has(part.title)) report(`操作台的名字没填或重复：${part.title}`);
      titles.add(part.title);
    }
  });
  return problems;
}

/** 讲一讲：每个知识点都认得出关键词、有参考讲解；词表里没有空的和重复的 */
export function checkTerms(nodes, terms) {
  const problems = terms.flatMap((word, i) => (!text(word) || word !== word.trim() || terms.indexOf(word) !== i ? [`关键词“${word}”是空的、带空格或重复了`] : []));
  for (const node of nodes) {
    if (!tellingKeywords(node, terms).length) problems.push(`${node.id}：说明里认不出关键词，在 terms.json 里加上`);
    if (!sampleTelling(node)) problems.push(`${node.id}：没有参考讲解`);
  }
  return problems;
}

const SUM = /[\d（）{][\d.（）{}/%+−×÷=＞＜>< …]*/g;
/** 算出一段算式，算不了是 undefined。只剩数字和加减乘除，是自己仓库里的内容 */
function valueOf(text) {
  const sum = text.replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)').replace(/([\d.]+)%/g, '($1/100)').replace(/（/g, '(').replace(/）/g, ')').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  if (!/^[\d.()+\-*/ ]+$/.test(sum)) return undefined;
  try {
    const value = new Function(`return ${sum}`)();
    return typeof value === 'number' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** 讲解里写的等式和大小算得对不对，如（3 + 5）× 6 ÷ 2 = 24、{1/4} + {2/4} = {3/4}、17 ÷ 5 = 3……2。返回不对的 */
export function wrongSums(said) {
  return [...said.matchAll(SUM)].flatMap(({ 0: run, index }) => {
    // 前面还连着没知道的数，如“□ + 130 = 400”“x − 5 = 3”，不能只算后半截
    if (/[+−×÷]\s*$/.test(said.slice(0, index))) return [];
    const parts = run.split(/([=＞＜><])/).map((part) => part.trim());
    const wrong = [];
    for (let i = 1; i < parts.length; i += 2) {
      // 句子里挨着的括号不算进来：“18（平方厘米”的左括号、前一句的右括号
      const left = parts[i - 1].replace(/^[）\s]+/, '');
      const right = parts[i + 1].replace(/[（\s.]+$/, '');
      if (!left || !right) continue;
      const rest = right.match(/^(\d+)\s*……\s*(\d+)$/);
      const [, whole, by] = left.match(/^(\d+) ÷ (\d+)$/) ?? [];
      if (rest) {
        if (Number(whole) !== by * rest[1] + Number(rest[2]) || Number(rest[2]) >= Number(by)) wrong.push(`${left} = ${right}`);
        continue;
      }
      const [a, b] = [valueOf(left), valueOf(right)];
      const same = Math.abs(a - b) < 1e-9;
      if (a === undefined || b === undefined || !(parts[i] === '=' ? same : !same && ('＞>'.includes(parts[i]) ? a > b : a < b))) wrong.push(`${left} ${parts[i]} ${right}`);
    }
    return wrong;
  });
}

/**
 * 知识讲解：三到六栏、每栏不太长、每栏都写了出处，等式算得对，要点具体、不和别的知识点重复。
 * 每个知识点都要有。ownPoints：要点用知识点自己的（数学）；不是的，要点和讲解写在一起（科学）
 */
export function checkLessons(nodes, lessons, { sources, uses }, ownPoints = false) {
  const problems = [];
  const ids = new Set(nodes.map(({ id }) => id));
  const points = new Map();
  const own = new Map(nodes.map((node) => [node.id, node.keyPoints]));
  for (const { id } of nodes) if (!lessons[id]) problems.push(`知识讲解 ${id}：还没有写`);
  for (const [id, { keyPoints = ownPoints ? (own.get(id) ?? []) : [], keywords, lesson }] of Object.entries(lessons)) {
    const report = (message) => problems.push(`知识讲解 ${id}：${message}`);
    if (!ids.has(id)) report('没有这个知识点');
    if (!(lesson?.length >= 3 && lesson.length <= 6)) report('要写三到六栏');
    if (new Set(lesson.map(({ title }) => title)).size !== lesson.length) report('栏目名字重复');
    lesson.forEach(({ title, text: body }, i) => {
      if (!text(title) || [...title].length > 8) report(`栏目名字没写或太长：${title}`);
      if (!text(body) || [...body].length > 90 || !/[。！？]$/.test(body) || /[「」]/.test(body)) report(`“${title}”没写、太长、没有句号，或者引号不对`);
      const from = uses[id]?.[i];
      if (!from?.length || from.some((key) => !sources[key])) report(`“${title}”没写出处`);
    });
    if (uses[id]?.length !== lesson.length) report('出处和栏目的数目对不上');
    if (!(keyPoints?.length >= 2 && keyPoints.length <= 4)) report('要点要两到四条');
    if (!(keywords?.length >= 3 && keywords.length <= MAX_KEYWORDS)) report('关键词要三到五个');
    const said = [...lesson.map(({ title, text: body }) => `${title}\n${body}`), ...keyPoints].join('\n');
    for (const word of keywords) if (!said.includes(word)) report(`关键词“${word}”在讲解里没出现`);
    for (const sum of wrongSums(said)) report(`算得不对：${sum}`);
    if (!ownPoints) for (const point of keyPoints) {
      if (points.has(point)) report(`要点和 ${points.get(point)} 重复：${point}`);
      points.set(point, id);
    }
  }
  for (const [key, { name, where }] of Object.entries(sources)) if (!text(name) || !text(where)) problems.push(`出处 ${key} 没写全`);
  return problems;
}

/** 科学：和数学一样查一遍，另外都要写明是科学，编号、题号、图号不能和数学的重；仿真实验的目录写得对 */
export function checkScience(nodes, questions, figures, math, labs = []) {
  const ids = new Set(labs.flatMap(({ id, parts }) => parts.map((part) => `${id}/${part.id}`)));
  const problems = [...checkContent(nodes, questions, figures, {}, {}, ids), ...checkPhet(labs, nodes)];
  const taken = new Set(math.map(({ id }) => id));
  for (const node of nodes) {
    if (node.subject !== 'science') problems.push(`${node.id}：没写是科学`);
    if (taken.has(node.id)) problems.push(`${node.id}：和数学的编号重复`);
    if (!node.id.startsWith('sci-')) problems.push(`${node.id}：科学的编号要用 sci- 开头，免得和数学的重`);
  }
  for (const id of Object.keys(figures)) if (!id.startsWith('sci-')) problems.push(`图 ${id}：科学的图号要用 sci- 开头`);
  for (const own of Object.values(questions).flat()) if (longAnswer(own)) problems.push(`${own.id}：答案比别的选项长出一截，挑最长的就能蒙对（改 scripts/science-options.mjs）`);
  return problems;
}

/** 答案比每个错误选项都长一半以上，还多出 3 个字以上，一眼就看得出 */
function longAnswer({ answer, wrong }) {
  const [own, other] = [[...answer].length, Math.max(...wrong.map((one) => [...one].length))];
  return own >= other * 1.5 && own - other >= 3;
}

/** 英语的单词表、句子、短文和表格 */
function englishProblems(node) {
  const problems = [];
  const report = (message) => problems.push(`${node.id}：${message}`);
  const sentence = (one) => text(one?.en) && text(one.zh) && /^[A-Z][\x20-\x7e]*[.?!]$/.test(one.en) && !/\s{2}/.test(one.en);
  for (const word of node.words ?? []) {
    if (!text(word.en) || !text(word.zh) || !/^[A-Za-z][A-Za-z' -]*$/.test(word.en)) report(`单词没写全，或者英文里有别的符号：${word.en}`);
    if (!text(word.ipa) || /\//.test(word.ipa)) report(`${word.en} 的音标没写，或者带了斜杠`);
    if (!sentence(word.example)) report(`${word.en} 的例句没写好，英文要大写开头、有句末标点`);
    else if (!word.example.en.toLowerCase().includes(word.en.toLowerCase())) report(`${word.en} 的例句里没有这个词`);
    if (word.gap !== undefined && !word.en.includes(word.gap)) report(`${word.en} 里没有要补的 ${word.gap}`);
  }
  for (const key of ['sentences', 'passage']) for (const one of node[key] ?? []) if (!sentence(one)) report(`句子没写好，英文要大写开头、有句末标点：${one?.en}`);
  for (const key of ['words', 'sentences']) {
    const list = node[key] ?? [];
    for (const side of ['en', 'zh']) if (new Set(list.map((one) => one[side])).size !== list.length) report(`${key} 里有重复的`);
    if (list.length > 0 && list.length < 4) report(`${key} 至少写 4 个，才凑得出四个选项`);
  }
  if (node.table && (node.table.length < 2 || node.table.some((row) => row.length !== node.table[0].length || !row.every(text)))) report('表格的格子没填满');
  if (!node.words && !node.sentences && !node.passage) report('没有单词、句子或短文');
  return problems;
}

/** 自动出的题：每个词、每句话能出的每一种都验算 */
function madeProblems(node) {
  const [words, sentences] = [node.words ?? [], node.sentences ?? []];
  const random = seeded(1);
  const made = [];
  for (let round = 0; round < 10; round++) {
    words.forEach((_, at) => {
      const { read, write } = wordAsks(words, at, true);
      for (const ask of [...read, ...write]) made.push(wordQuestion(words, at, ask, random, true));
    });
    sentences.forEach((_, at) => sentenceAsks(sentences, at, true).forEach((ask) => made.push(sentenceQuestion(sentences, at, ask, random))));
  }
  return made.flatMap((question) => {
    const problem = verifyEnglish(question, node);
    return problem ? [`${node.id}：${problem}（${question.prompt}）`] : [];
  });
}

/** 英语：和别的一样查一遍，另外查单词表、句子和听的题；taken 是别的学科的知识点 */
export function checkEnglish(nodes, questions, taken) {
  const others = new Set(taken.map(({ id }) => id));
  const problems = checkContent(nodes, questions);
  if (problems.length) return problems;
  for (const node of nodes) {
    if (node.subject !== 'english') problems.push(`${node.id}：没写是英语`);
    if (!node.id.startsWith('eng-') || others.has(node.id)) problems.push(`${node.id}：英语的编号要用 eng- 开头，不能和别的学科重复`);
    problems.push(...englishProblems(node), ...madeProblems(node));
    for (const { id, prompt, say, passage, wrong } of questions[node.id] ?? []) {
      if (say !== undefined && (!text(say) || prompt.includes(say) || !prompt.startsWith('听一听'))) problems.push(`${id}：听的题，题干要写“听一听”，不能把读的写出来`);
      if (say === undefined && prompt.startsWith('听一听')) problems.push(`${id}：没写要读什么`);
      if (passage !== undefined && !text(passage)) problems.push(`${id}：短文是空的`);
      if (!wrong.length) problems.push(`${id}：没有错误选项`);
    }
  }
  return problems;
}

/** 语文要会写的字：读音、带它的词、形近字和笔画都齐 */
function charProblems(node, hanzi) {
  const problems = [];
  const report = (message) => problems.push(`${node.id}：${message}`);
  const chars = node.chars ?? [];
  for (const { char, pinyin, word, near } of chars) {
    if (!/^\p{Script=Han}$/u.test(char ?? '')) { report(`不是一个汉字：${char}`); continue; }
    if (!/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+$/.test(pinyin ?? '')) report(`${char} 的拼音不对`);
    if ((word ?? '').split(char).length !== 2 || word.length < 2) report(`${char} 的词里要正好有一个这个字：${word}`);
    if (!Array.isArray(near) || near.length > 3 || new Set([char, ...near]).size !== near.length + 1 || !near.every((one) => /^\p{Script=Han}$/u.test(one))) report(`${char} 的形近字不对，最多三个，不能重复`);
    const data = hanzi[char];
    if (!data?.strokes?.length || data.strokes.length !== data.medians?.length || data.medians.some((line) => line.length < 2)) report(`${char} 没有笔画资料，或者不全`);
  }
  if (new Set(chars.map(({ char }) => char)).size !== chars.length) report('要写的字有重复');
  return problems;
}

/** 语文的词语：拼音和字数对得上，意思里不能露出这个词，近反义词在一组里不打架 */
function phraseProblems({ id, phrases }) {
  if (!phrases) return [];
  const problems = [];
  const report = (message) => problems.push(`${id}：${message}`);
  if (phrases.length < 4) report('词语不到四个，凑不够选项');
  for (const { text: word, pinyin, means, near, against } of phrases) {
    if (!/^\p{Script=Han}{2,}(，\p{Script=Han}+)*$/u.test(word ?? '')) { report(`词语写得不对：${word}`); continue; }
    if (!/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+(,? [a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+)*$/.test(pinyin ?? '') || pinyin.split(' ').length !== word.replace(/，/g, '').length) report(`${word} 的拼音不对，一个字一个，用空格分开`);
    if (!text(means) || means.includes(word)) report(`${word} 没写意思，或者意思里又用了这个词`);
    for (const other of [near, against]) if (other !== undefined && !/^\p{Script=Han}{2,}$/u.test(other)) report(`${word} 的近义词、反义词不对：${other}`);
    if (near !== undefined && near === against) report(`${word} 的近义词和反义词一样`);
  }
  for (const key of ['text', 'means']) if (new Set(phrases.map((one) => one[key])).size !== phrases.length) report('有两个词的写法或意思一样');
  return problems;
}

/** 语文要背的：每句有标点、有意思，挖空的在句子里 */
function reciteProblems({ id, recite }) {
  if (!recite) return [];
  const problems = [];
  const report = (message) => problems.push(`${id}：${message}`);
  const { title, author, lines } = recite;
  if (!text(title) || !text(author) || !(lines?.length >= 2)) report('要背的没写题目、作者，或者不到两句');
  for (const line of lines ?? []) {
    if (!/^\p{Script=Han}+(，\p{Script=Han}+)*[，。？！；]$/u.test(line.text ?? '')) report(`一句里只有汉字和逗号，最后一个标点：${line.text}`);
    if (!text(line.means)) report(`没写意思：${line.text}`);
    if (line.gap !== undefined && (line.text ?? '').split(line.gap).length !== 2) report(`要挖的字不在句子里，或者有两处：${line.gap}`);
    if ([...(line.near ?? '')].some((char) => (line.text ?? '').includes(char))) report(`容易混的字，句子里本来就有：${line.text}`);
  }
  for (const key of ['text', 'means']) if (new Set((lines ?? []).map((line) => line[key])).size !== (lines ?? []).length) report('有两句一样');
  return problems;
}

/** 语文：和别的一样查一遍，另外查字和要背的，自动出的题每一种都验算；taken 是别的学科的知识点 */
export function checkChinese(nodes, questions, hanzi, taken) {
  const others = new Set(taken.map(({ id }) => id));
  const problems = checkContent(nodes, questions);
  if (problems.length) return problems;
  for (const node of nodes) {
    if (node.subject !== 'chinese') problems.push(`${node.id}：没写是语文`);
    if (!node.id.startsWith('chi-') || others.has(node.id)) problems.push(`${node.id}：语文的编号要用 chi- 开头，不能和别的学科重复`);
    const bad = [...charProblems(node, hanzi), ...phraseProblems(node), ...reciteProblems(node)];
    problems.push(...bad);
    if (bad.length) continue;
    const { chars = [], phrases = [], recite } = node;
    const random = seeded(1);
    for (let round = 0; round < 10; round++) {
      const made = [
        ...chars.flatMap((one, at) => charAsks(one).map((ask) => charQuestion(chars, at, ask, random))),
        ...phrases.flatMap((one, at) => phraseAsks(one).map((ask) => phraseQuestion(phrases, at, ask, random))),
        ...(recite?.lines ?? []).flatMap((_, at) => lineAsks(recite, at).map((ask) => lineQuestion(recite, at, ask, random))),
      ];
      for (const question of made) {
        const problem = verifyChinese(question, node);
        if (problem) problems.push(`${node.id}：${problem}（${question.prompt}）`);
      }
    }
  }
  const used = new Set(nodes.flatMap(({ chars = [] }) => chars.map(({ char }) => char)));
  for (const char of Object.keys(hanzi)) if (!used.has(char)) problems.push(`笔画资料里的“${char}”没有用到`);
  return problems;
}

/** PhET 的仿真实验：写定了版本，直接打开第几页写对了，每个操作台给一个科学知识点用，名字不重复 */
export function checkPhet(labs, nodes) {
  const problems = [];
  const titles = new Set();
  const used = new Map();
  const byId = new Map(nodes.map((node) => [node.id, node]));
  labs.forEach(({ id, title, sim, version, book, parts }, i) => {
    const report = (message) => problems.push(`仿真实验 ${id}：${message}`);
    if (!text(id) || !text(title) || !/^[a-z-]+$/.test(sim ?? '') || !/^\d+\.\d+\.\d+$/.test(version ?? '') || !Number.isInteger(book?.grade) || ![1, 2].includes(book.term) || !parts?.length) {
      return report('没填全，或者名字、版本的写法不对');
    }
    if (id !== `phet-${sim}` || labs.findIndex((other) => other.id === id || other.title === title) !== i) report('编号要写成 phet-仿真实验的名字，编号和名字不能重复');
    for (const part of parts) {
      if (!text(part.id) || !text(part.title) || titles.has(part.title)) report(`操作台的编号、名字没填或名字重复：${part.title}`);
      titles.add(part.title);
      if (part.screen !== undefined && !(Number.isInteger(part.screen) && part.screen >= 1)) report(`${part.id} 的页数要从 1 数`);
      const node = byId.get(part.node);
      if (!node) report(`${part.id} 给的知识点 ${part.node} 不存在`);
      else if (node.lab !== `${id}/${part.id}`) report(`${part.node} 没有用上 ${part.id}，重新生成一次科学的内容`);
      if (used.has(part.node)) report(`${part.node} 配了两个操作台`);
      used.set(part.node, part.id);
    }
  });
  return problems;
}

function drawable({ type, ...params }) {
  const template = visualTemplates.get(type);
  return Boolean(template) && validate(template, params).ok;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const nodes = json('packages/content/nodes.json');
  const questions = json('packages/content/questions.json');
  const varied = json('packages/content/varied.json');
  const more = json('packages/content/more.json');
  const page = (id) => {
    const file = new URL(`../apps/web/labs/pages/${id}.html`, import.meta.url);
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  };
  const science = json('packages/content/science/nodes.json');
  const scienceQuestions = json('packages/content/science/questions.json');
  const scienceLabs = json('packages/content/science/labs.json');
  const lessons = json('packages/content/science/lessons.json');
  const mathLessons = json('packages/content/lessons.json');
  const english = json('packages/content/english/nodes.json');
  const englishQuestions = json('packages/content/english/questions.json');
  const chinese = json('packages/content/chinese/nodes.json');
  const chineseQuestions = json('packages/content/chinese/questions.json');
  const problems = [
    ...checkContent(nodes, questions, json('packages/content/figures.json'), varied, more),
    ...checkLabs(LABS, page),
    ...checkTerms(nodes.map((node) => ({ ...node, ...mathLessons[node.id] })), json('packages/content/terms.json').math),
    ...checkTerms(science.map((node) => ({ ...node, ...lessons[node.id] })), json('packages/content/terms.json').science),
    ...checkLessons(nodes, mathLessons, json('packages/content/lesson-sources.json'), true),
    ...checkLessons(science, lessons, json('packages/content/science/lesson-sources.json')),
    ...checkScience(science, scienceQuestions, json('packages/content/science/figures.json'), nodes, scienceLabs),
    ...checkTerms(english, json('packages/content/terms.json').english),
    // 要点、关键词和讲解写在知识点里
    ...checkLessons(english, Object.fromEntries(english.map(({ id, keyPoints, keywords, lesson }) => [id, { keyPoints, keywords, lesson }])), json('packages/content/english/lesson-sources.json')),
    ...checkEnglish(english, englishQuestions, [...nodes, ...science]),
    ...checkTerms(chinese, json('packages/content/terms.json').chinese),
    ...checkLessons(chinese, Object.fromEntries(chinese.map(({ id, keyPoints, keywords, lesson }) => [id, { keyPoints, keywords, lesson }])), json('packages/content/chinese/lesson-sources.json')),
    ...checkChinese(chinese, chineseQuestions, json('packages/content/chinese/hanzi.json'), [...nodes, ...science, ...english]),
    ...readingProblems(),
  ];
  const silent = missingVoices();
  if (silent.length) console.log(`提醒：有 ${silent.length} 条还没有合成声音，先用设备自己的声音读，如“${silent[0]}”。合成的办法见 scripts/voices/README.md`);
  for (const problem of problems) console.error(problem);
  console.log(problems.length ? `内容检查发现 ${problems.length} 个问题` : `内容检查通过：数学 ${nodes.length} 个知识点，${Object.values(questions).flat().length} 道写好的题，其中 ${Object.keys(varied).length} 道每次换数，另外多备了 ${Object.values(more).flat().length} 道轮着出，${LAB_IDS.size} 个操作台，${Object.keys(mathLessons).length} 个写了知识讲解；科学 ${science.length} 个知识点，${Object.values(scienceQuestions).flat().length} 道写好的题，${scienceLabs.flatMap(({ parts }) => parts).length} 个仿真实验的操作台，${Object.keys(lessons).length} 个写了知识讲解；英语 ${english.length} 个知识点，${english.flatMap(({ words = [] }) => words).length} 个单词，${english.flatMap(({ sentences = [] }) => sentences).length} 个句子，${Object.values(englishQuestions).flat().length} 道写好的题；语文 ${chinese.length} 个知识点，${chinese.flatMap(({ chars = [] }) => chars).length} 个要写的字，${chinese.flatMap(({ phrases = [] }) => phrases).length} 个词语，${chinese.filter(({ recite }) => recite).length} 篇要背的，${Object.values(chineseQuestions).flat().length} 道写好的题`);
  process.exitCode = problems.length ? 1 : 0;
}
