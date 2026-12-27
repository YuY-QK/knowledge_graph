// 录入模板：两张要填的表和一张说明。改列名时，导入（plan.ts）跟着变
import { ALL_BOOKS, bookName, lessonText, sentencesText, wordsText, type Graph } from '@kg/core';
import { FUNCTIONS, plainFractions } from '@kg/templates';
import { findLab, LABS } from './labs.ts';
import { writeWorkbook, type SheetToWrite } from './xlsx.ts';

export const NODE_SHEET = '知识点';
export const QUESTION_SHEET = '题目';
/** 第一格这样开头的是示例，导入时跳过 */
export const SAMPLE = '（例）';

export const NODE_COLUMNS = {
  title: '名字', book: '哪一册', requires: '要先会的知识点', summary: '一句话说明', example: '例子', keyPoints: '要点', lab: '动手看看', keywords: '讲的关键词', telling: '参考讲解', lesson: '知识讲解', words: '单词', sentences: '句子',
} as const;
export const QUESTION_COLUMNS = {
  node: '知识点', prompt: '题目', answer: '正确答案', wrong1: '错误答案1', wrong2: '错误答案2', wrong3: '错误答案3', hint: '答错时的提示', vars: '数字范围', way: '孩子怎么答',
} as const;
/** “动手看看”写了它，就是不用 */
export const NO_LAB = '不用';
/** “孩子怎么答”这一列能写的 */
export const WAYS = { fill: '自己填', pick: '从选项里选' } as const;
const LAB_SHEET = '互动页面';

const NODE_WIDTHS = [24, 14, 28, 40, 40, 40, 28, 28, 50, 60, 40, 50];
const QUESTION_WIDTHS = [24, 46, 18, 14, 14, 14, 30, 30, 14];

const NODE_SAMPLES = [
  [`${SAMPLE}两位数加一位数`, '一年级下册', '9加几', '先算个位，满十向十位进 1。', '28 + 5：8 + 5 = 13，20 + 13 = 33。', '个位和个位相加\n满十进一', '把两个数拆进十位箱和个位箱', '个位、满十、进 1', '先看个位，8 加 5 等于 13，满十了，向十位进 1，所以是 33。', '怎么算：先把个位上的数加起来，再加上几十。\n容易弄错：个位满十了，别忘了向十位进 1。', '', ''],
  [`${SAMPLE}朋友的样子`, '五年级上册', '', '认识说人的词。', '', '听到、看到知道意思\n会拼 clever', '', '', '', '', '*clever /ˈklevə(r)/ 聪明的\nteam 队', "What's he like? 他是什么样的人？\nHe's tall and strong. 他又高又壮。"],
];
const QUESTION_SAMPLES = [
  [`${SAMPLE}两位数加一位数`, '28 + 5 = ？', '33', '23', '32', '', '个位 8 + 5 满十了，别忘了进 1', '', ''],
  [`${SAMPLE}两位数加一位数`, '[a] + [b] = ？', '[a+b]', '', '', '', '先看个位有没有满十', 'a=11~89；b=2~9', WAYS.fill],
  [`${SAMPLE}两位数加一位数`, '小明有 [a] 颗糖，吃了 [b] 颗，还剩几颗？', '[a-b]颗', '[a+b]颗', '', '', '吃掉了，要用减法', 'a=11~30；b=2~9；a>b', ''],
];

const GUIDE = [
  ['怎么填', ''],
  ['1', `填“${NODE_SHEET}”和“${QUESTION_SHEET}”两张表，深蓝色标题的必填，其他可以空着。只填一张也行。`],
  ['2', `“${SAMPLE}”开头的是示例，导入时会跳过，删不删都行。`],
  ['3', '填好后保存成 .xlsx，在应用里点“家长 → 内容”，打开最下面的“用 Excel 表格导入、导出”，点“导入表格”。导入前会先告诉你要加什么、哪一行有问题。'],
  ['4', '改过以后可以再导入一次：名字一样的会更新，不会重复添加；空着的格子不会冲掉原来的内容。'],
  ['', ''],
  ['知识点', ''],
  ['名字', '最多 16 个字，不能重名。星图上显示的就是它。排在前面的先学。'],
  ['哪一册', '如 一年级上册，也可以写 一上、5下。空着就和上一行一样。'],
  ['要先会的知识点', '写名字，有几个就用顿号或换行隔开。不知道可以先空着，以后在应用里补。'],
  ['要点', '一行写一条（按 Alt+回车 换行，Mac 上是 Option+回车），或者用分号隔开。孩子讲一讲时，家长照着它打勾。'],
  ['动手看看', `知识卡片上“做”这一步打开哪个操作台。从下拉里挑一个，全部名字在“${LAB_SHEET}”表里。没有合适的就空着；要去掉原来的，写“${NO_LAB}”。`],
  ['讲的关键词', '孩子讲一讲之前看到的提示，写 3 到 5 个，用顿号隔开。空着就从说明里自动挑。'],
  ['参考讲解', '孩子讲完以后能看的一段话，写成说给同学听的样子。空着就用知识讲解或说明、例子拼一段。'],
  ['知识讲解', '知识卡片上“学”里一栏一栏的讲解。一行写一栏，写成“栏目名：内容”，如“是什么：……”“容易弄错：……”。栏目名最多 8 个字。'],
  ['单词', '英语用。一行一个，先英文后中文，如“clever 聪明的”；音标可以写在中间，如“clever /ˈklevə(r)/ 聪明的”。前面加 * 的要会拼，其他的认识就行。写好就自动出听、选、拼的题，不用再填“题目”表。'],
  ['句子', '英语用。一行一句，先英文后中文，如“He is tall. 他个子高。”。写好就自动出听句子、连词成句的题。'],
  ['', ''],
  ['题目', ''],
  ['知识点', `写知识点的名字。它要在“${NODE_SHEET}”表里，或者应用里已经有。空着就和上一行一样。`],
  ['错误答案', '最多 3 个。答案里有数字，或者是 对、错、大于小于号 时，可以不填，自动配。其他的至少填 1 个。'],
  ['分数', '直接写 1/2，会显示成竖着的分数。'],
  ['孩子怎么答', `空着就是从选项里选。写“${WAYS.fill}”，孩子用数字键盘填，不用写错误答案；答案里要有数。`],
  ['', ''],
  ['一道题变成很多道', ''],
  ['写法', '把会变的数写成方括号加字母，如 [a] + [b]，再在“数字范围”里写 a=2~9；b=2~9。每次做题都会换数。'],
  ['答案', '方括号里可以写算式，如 [a+b]、[a*b]、[(a+b)÷2]。方括号外面的字照原样显示，如 [a+b]个。'],
  ['条件', '接在数字范围后面，用分号隔开，如 a>b、a+b>10、a是b的倍数。'],
  ['自动保证', '得数是负数或除不尽的，不会出。'],
  ['还能用', `${Object.keys(FUNCTIONS).map((name) => `${name}(a,b)`).join('、')}，都写在方括号里。`],
  ['', ''],
  ['找人或 AI 帮忙填', '把这个文件和课本目录、练习题的照片一起给它，请它照这张说明填。填完自己先看一遍，再导入。'],
];

const columns = (names: Record<string, string>, widths: number[], stars: string[]) =>
  Object.entries(names).map(([key, title], i) => ({ title, width: widths[i]!, star: stars.includes(key) }));

function build(nodes: string[][], questions: string[][]): Uint8Array<ArrayBuffer> {
  const sheets: SheetToWrite[] = [
    { name: '填写说明', columns: [{ title: '项目', width: 20 }, { title: '说明', width: 110 }], rows: GUIDE },
    {
      name: NODE_SHEET,
      columns: columns(NODE_COLUMNS, NODE_WIDTHS, ['title', 'book']),
      rows: nodes,
      choices: [
        { column: 1, formula: `"${ALL_BOOKS.map(bookName).join(',')}"` },
        { column: 6, formula: `${LAB_SHEET}!$B$2:$B$${LABS.length + 1}` },
      ],
    },
    {
      name: QUESTION_SHEET,
      columns: columns(QUESTION_COLUMNS, QUESTION_WIDTHS, ['node', 'prompt', 'answer']),
      rows: questions,
      choices: [
        { column: 0, formula: `${NODE_SHEET}!$A$2:$A$2000` },
        { column: 8, formula: `"${Object.values(WAYS).join(',')}"` },
      ],
    },
    { name: LAB_SHEET, columns: [{ title: '哪一册', width: 14 }, { title: '名字', width: 34 }], rows: LABS.map((lab) => [bookName(lab.book), lab.title]) },
  ];
  return writeWorkbook(sheets);
}

export const blankTemplate = () => build(NODE_SAMPLES, QUESTION_SAMPLES);

/** 把现在的知识点和自己出的题写成同样格式的表格，改好可以再导入 */
export function exportContent(graph: Graph): Uint8Array<ArrayBuffer> {
  const titleOf = (id: string) => graph.byId.get(id)?.title;
  return build(
    graph.nodes.map((node) => [
      node.title,
      bookName(node.book),
      node.requires.map(titleOf).filter(Boolean).join('\n'),
      ...[node.summary, node.example, node.keyPoints.join('\n')].map(plainFractions),
      findLab(node.lab)?.title ?? '',
      // 自动来的不写进去，不然导回来就定死了
      plainFractions(node.keywords?.join('、') ?? ''),
      plainFractions(node.telling ?? ''),
      plainFractions(lessonText(node.lesson)),
      wordsText(node.words),
      sentencesText(node.sentences),
    ]),
    graph.nodes.flatMap((node) =>
      node.questions.map(({ prompt, answer, wrong, hint, vars, fill }) => [
        node.title,
        ...[prompt, answer, wrong[0] ?? '', wrong[1] ?? '', wrong[2] ?? '', hint ?? ''].map(plainFractions),
        vars ?? '',
        fill ? WAYS.fill : WAYS.pick,
      ])),
  );
}
