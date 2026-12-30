// 家长能填的参数里，走到上下限和各种组合，出的题都用独立验算核对
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { quizTemplates, validate, visualTemplates } from '../packages/templates/src/index.ts';
import { checkContent, checkChinese, checkEnglish, checkLabs, checkLessons, checkScience, wrongSums } from './check-content.mjs';
import { verifyChinese } from './verify-chinese.mjs';
import { verifyEnglish } from './verify-english.mjs';
import { ENOUGH, moreProblems } from './more-check.mjs';
import { seeded } from './seeded.mjs';
import { answerFor, applyMarks, fitsOriginal } from './vary-check.mjs';
import { deriveFormulas } from './vary-question.mjs';
import { verifyQuestion } from './verify-question.mjs';

const content = (name) => JSON.parse(readFileSync(new URL(`../packages/content/${name}.json`, import.meta.url), 'utf8'));
const [nodes, questions, figures, varied, more] = ['nodes', 'questions', 'figures', 'varied', 'more'].map(content);

/** 一项参数的边界值 */
function edges(spec) {
  switch (spec.kind) {
    case 'number':
      return [spec.min, spec.max];
    case 'range':
      return [[spec.min, spec.min], [spec.max, spec.max], [spec.min, spec.max], [spec.min, spec.min + 1], [spec.max - 1, spec.max]];
    case 'toggle':
      return [true, false];
    case 'choice':
      return spec.options.map((o) => o.value);
    case 'multi':
      return [...spec.options.map((o) => [o.value]), spec.options.map((o) => o.value)];
  }
}

/** 随机填一套参数 */
function anything(spec, random) {
  const whole = (min, max) => min + Math.floor(random() * (max - min + 1));
  if (spec.kind === 'number') return whole(spec.min, spec.max);
  if (spec.kind === 'range') {
    // 一半填小范围，更容易碰到凑不满选项的情况
    const a = whole(spec.min, random() < 0.5 ? Math.min(spec.max, spec.min + 12) : spec.max);
    return [a, random() < 0.5 ? Math.min(spec.max, a + whole(0, 2)) : whole(a, spec.max)];
  }
  if (spec.kind === 'multi') {
    const some = spec.options.filter(() => random() < 0.3).map((o) => o.value);
    return some.length ? some : [spec.options[whole(0, spec.options.length - 1)].value];
  }
  const all = edges(spec);
  return all[whole(0, all.length - 1)];
}

function run(template, params, rounds, seed) {
  const result = validate(template, params);
  if (!result.ok) return 0;
  const random = seeded(seed);
  for (let i = 0; i < rounds; i++) {
    const question = template.generate(result.params, random);
    const problem = verifyQuestion(question);
    if (problem) throw new Error(`${template.id} ${JSON.stringify(params)}：${problem}（${question.prompt}）`);
    if (question.visual) {
      const { type, ...visual } = question.visual;
      expect(validate(visualTemplates.get(type), visual)).toMatchObject({ ok: true });
    }
  }
  return 1;
}

/** 让某个参数真正起作用的其他设置 */
const CONTEXTS = {
  'compose': [{}, { ask: ['make-teen', 'ones-of-teen'] }],
  'integer-arithmetic': [{}, { op: '-' }, { op: '×' }],
  'fraction-arithmetic': [
    {},
    { reduce: true },
    { form: 'different' },
    { form: 'different', reduce: true },
    { form: 'mixed' },
    { form: 'mixed', reduce: true },
  ],
  'factor-multiple': [{}, { ask: ['lcm'] }, { ask: ['gcd'] }],
  'fraction-convert': [{}, { ask: ['reduce'] }, { ask: ['lcd', 'convert'] }],
  'classify': [{}, { concepts: ['unit', 'unit-count', 'part-of-whole'] }],
  'decimal-arithmetic': [{}, { op: '÷' }, { op: '÷', aPlaces: [0, 0], bPlaces: [1, 2] }],
  'algebra': [{}, { ask: ['divide', 'times-subtract', 'bracket'] }, { ask: ['pick-equation', 'solve-problem'] }],
  'area': [{}, { shapes: ['triangle', 'trapezoid'], ask: ['area', 'height'] }],
};

describe.each([...quizTemplates.values()])('题型 $id', (template) => {
  it('每项参数取到上下限时各出 200 道，验算通过', () => {
    let used = 0;
    for (const context of CONTEXTS[template.id] ?? [{}]) {
      used += run(template, context, 200, 1);
      for (const spec of template.params) {
        for (const value of edges(spec)) used += run(template, { ...context, [spec.key]: value }, 200, 2);
      }
    }
    expect(used).toBeGreaterThan(0);
  });

  it('参数随便组合：要么说明哪里不对，要么出的题都正确', () => {
    const random = seeded(7);
    for (let i = 0; i < 600; i++) {
      const params = Object.fromEntries(template.params.map((spec) => [spec.key, anything(spec, random)]));
      const result = validate(template, params);
      if (!result.ok) expect(result.message).toMatch(/[一-龥]/);
      else run(template, params, 20, i);
    }
  });
});

it('整数计算里和进位、配图有关的组合', () => {
  const template = quizTemplates.get('integer-arithmetic');
  const cases = [
    { op: '+', a: [0, 0], b: [0, 0] },
    { op: '×', a: [0, 0], b: [0, 99] },
    { op: '×', a: [99, 99], b: [99, 99] },
    { op: '-', a: [0, 99], b: [0, 99], carry: true },
    { op: '+', a: [99, 99], b: [99, 99], carry: true },
    { op: '+', a: [1, 9], b: [1, 9], result: [11, 18], method: 'make-ten', visual: 'ten-frame' },
    { op: '+', a: [1, 9], b: [1, 9], result: [11, 18], method: 'swap' },
    { op: '+', a: [30, 30], b: [30, 30], visual: 'dots' },
    { op: '+', a: [0, 10], b: [0, 10], visual: 'ten-frame' },
  ];
  for (const params of cases) expect(run(template, params, 200, 3), JSON.stringify(params)).toBe(1);
});

describe('内容检查和独立验算', () => {
  const changed = (id, change) => {
    const [copy, own, drawn, made] = structuredClone([nodes, questions, figures, varied]);
    change(copy.find((n) => n.id === id), own, drawn, made);
    // 换数的题逐道验算很慢，只看这次改过的
    const touched = Object.fromEntries(Object.entries(made).filter(([key, one]) => JSON.stringify(one) !== JSON.stringify(varied[key])));
    return checkContent(copy, own, drawn, touched).join('\n');
  };

  it('自带的内容没有问题', () => expect(checkContent(nodes, questions, figures, varied, more)).toEqual([]), 30_000);

  it('每个知识点都换得出不一样的题：有会变的，或者备了够多的固定题', () => {
    const few = nodes.filter(({ id, quizzes }) => !quizzes.length && !questions[id].some((one) => varied[one.id]) && questions[id].length + (more[id]?.length ?? 0) < ENOUGH);
    expect(few.map(({ title }) => title)).toEqual([]);
  });

  it('多备的题：重复、编号不对、算式不对、备得太少都查得出', () => {
    const [first, second, ...rest] = structuredClone(more.p255);
    const bad = moreProblems(questions, { p255: [first, { ...second, id: 'p254-x1', prompt: first.prompt, answer: first.answer, hint: '3 + 4 = 8' }] }).join('\n');
    for (const word of ['编号不是', '和别的题一样', '算式不对', '不够轮着出']) expect(bad).toContain(word);
    expect(moreProblems(questions, { p255: [first, second, ...rest] })).toEqual([]);
  });

  it('自带的科学内容没有问题；仿真实验的目录写错了查得出', () => {
    const science = (name) => content(`science/${name}`);
    const [all, own, drawn, labs] = ['nodes', 'questions', 'figures', 'labs'].map(science);
    expect(checkScience(all, own, drawn, nodes, labs)).toEqual([]);
    const [copy, wrong, long] = structuredClone([all, labs, own]);
    long['sci-p001'][0].answer = '植物会一天一天慢慢地生长，石头不会';
    copy[0].subject = undefined;
    copy[1].id = 'p002';
    wrong[0].version = 'latest';
    wrong[1].parts[0].screen = 0;
    wrong[2].parts[0].node = 'sci-p001';
    wrong[3].parts[0].title = wrong[2].parts[0].title;
    const bad = checkScience(copy, long, drawn, nodes, wrong).join('\n');
    for (const word of ['长出一截', '没写是科学', '和数学的编号重复', 'sci- 开头', '版本的写法不对', '页数要从 1 数', '没有用上', '名字重复']) expect(bad).toContain(word);
  });

  it('自带的英语内容没有问题；单词、句子、听的题写错了查得出', () => {
    const [all, own] = ['nodes', 'questions'].map((name) => content(`english/${name}`));
    expect(checkEnglish(all, own, nodes)).toEqual([]);
    const [copy, wrong] = structuredClone([all, own]);
    copy[0].words[0].ipa = '';
    copy[0].words[1].example.en = 'He is good.';
    copy[2].subject = undefined;
    copy[1].words[0].gap = 'zz';
    copy[3].sentences[0].en = 'no mark';
    copy[3].table[1].pop();
    const heard = wrong[copy[2].id].find(({ say }) => say);
    delete heard.say;
    const bad = checkEnglish(copy, wrong, nodes).join('\n');
    for (const word of ['音标没写', '例句里没有这个词', '没写是英语', '没有要补的', '句末标点', '格子没填满', '没写要读什么']) expect(bad).toContain(word);
  });

  it('英语题的验算：答案错了、错误选项也对，都查得出', () => {
    const words = [{ en: 'cat', zh: '猫' }, { en: 'kitty', zh: '猫' }, { en: 'dog', zh: '狗' }];
    const make = (values, extra = {}) => ({ prompt: '“猫”用英语怎么说？', source: { word: 0 }, options: values.map((value, i) => ({ value, correct: i === 0 })), ...extra });
    expect(verifyEnglish(make(['cat', 'dog']), { words })).toBeNull();
    expect(verifyEnglish(make(['dog', 'cat']), { words })).toContain('对不上');
    expect(verifyEnglish(make(['cat', 'kitty']), { words })).toContain('也对');
    expect(verifyEnglish(make(['cat'], { prompt: '把单词补完整：猫', letters: 'c_p' }), { words })).toContain('对不上');
  });

  it('自带的语文内容没有问题；字、诗句写错了查得出', () => {
    const [all, own, hanzi] = ['nodes', 'questions', 'hanzi'].map((name) => content(`chinese/${name}`));
    expect(checkChinese(all, own, hanzi, nodes)).toEqual([]);
    const [copy, strokes] = structuredClone([all, hanzi]);
    const { chars } = copy.find((node) => node.id === 'chi-5a-u4-l11-zi');
    chars[0].word = '春天';
    chars[1].pinyin = 'nai3';
    delete strokes[chars[2].char];
    chars[3].near = [chars[3].char];
    const [one, two] = ['chi-5a-u4-shi-er', 'chi-5a-u4-lin-an-di'].map((id) => copy.find((node) => node.id === id));
    one.recite.lines[0].gap = '没有';
    one.recite.lines[1].text = '但悲不见九州同';
    two.recite.lines[0].near = '山';
    two.subject = undefined;
    const bad = checkChinese(copy, own, strokes, nodes).join('\n');
    for (const word of ['要正好有一个这个字', '拼音不对', '没有笔画资料', '形近字不对', '要挖的字不在句子里', '最后一个标点', '句子里本来就有', '没写是语文']) expect(bad).toContain(word);
  });

  it('语文题的验算：答案错了、字块不够，都查得出', () => {
    const recite = { title: '示儿', lines: [{ text: '死去元知万事空，', means: '甲' }, { text: '但悲不见九州同。', means: '乙' }] };
    const make = (extra) => ({ prompt: '把《示儿》的这一句补完整。', source: { line: 1 }, cloze: '但悲不见__同。', tiles: ['州', '九', '洲'], options: [{ value: '但悲不见九州同。', correct: true }], ...extra });
    expect(verifyChinese(make({}), { recite })).toBeNull();
    expect(verifyChinese(make({ tiles: ['州', '洲', '六'] }), { recite })).toContain('字块不够');
    expect(verifyChinese(make({ cloze: '但悲不闻__同。' }), { recite })).toContain('和原文不一样');
    expect(verifyChinese(make({ prompt: '“死去元知”的下一句是什么？', cloze: '_______。' }), { recite })).toContain('对不上');
    const chars = [{ char: '祭', pinyin: 'jì', word: '家祭', near: ['蔡'] }];
    const char = (asked, extra) => ({ prompt: `看拼音，把缺的字写出来：${asked}`, source: { char: 0 }, write: '祭', options: [{ value: '祭', correct: true }], ...extra });
    expect(verifyChinese(char('家（jì）'), { chars })).toBeNull();
    expect(verifyChinese(char('家祭（jì）'), { chars })).toContain('对不上');
    expect(verifyChinese(char('家（jì）', { write: '蔡' }), { chars })).toContain('写哪个字');
  });

  it('操作台的目录：重名、没填全、少了文件、页面里没有都查得出', () => {
    const lab = (id, title, part = 'lab') => ({ id, title, book: { grade: 1, term: 1 }, parts: [{ id: part, title: `${title}的操作台` }] });
    const page = '<section aria-labelledby="lab-title">';
    expect(checkLabs([lab('a', '甲'), lab('b', '乙')], () => page)).toEqual([]);
    expect(checkLabs([lab('a', '甲'), lab('b', '甲'), { id: 'c', title: '丙' }, lab('d', '丁', 'other')], (id) => (id === 'a' ? undefined : page))).toEqual([
      expect.stringMatching(/a：没有这一页/), expect.stringMatching(/b：编号或名字重复/), expect.stringMatching(/c：没填全/), expect.stringMatching(/d：页面里没有 other/),
    ]);
  });

  it.each([
    ['add9', (n) => (n.quizzes[0].mistakes['forgot-to-split'].root = 'mult'), '不在前置链上'],
    ['add9', (n) => (n.quizzes[0].mistakes.nothing = {}), '没有错误 nothing'],
    ['add9', (n) => (n.quizzes[0].template = 'nothing'), '没有题型'],
    ['add9', (n) => (n.quizzes[0].params.a = [9, 120]), '第一个数的范围'],
    ['add9', (n) => (n.visual = { type: 'nothing' }), '没有插图'],
    ['add9', (n) => (n.lab = 'nothing'), '没有操作台'],
    ['add9', (n) => (n.requires = ['add876']), '绕成了圈'],
    ['add9', (n) => (n.requires = ['lcm']), '比自己学得晚'],
    ['add9', (n) => (n.id = 'add10'), '编号重复'],
    ['add9', (n) => (n.summary = ''), 'summary'],
    ['p014', (n, own) => delete own.p014, '一道题也没有'],
    ['add9', (n, own) => (own.add9[0].answer = ''), 'add9-1'],
    ['add9', (n, own) => (own.add9[1].id = 'add9-1'), '题目编号重复'],
    ['add9', (n, own) => (own.gone = []), '没有这个知识点'],
    ['p014', (n, own) => own.p014[0].figures.pop(), '选项的图和选项对不上'],
    ['add9', (n) => (n.exampleFigure = 'nothing'), '没有图'],
    ['add9', (n, own, drawn) => (drawn.more = '<svg viewBox="0 0 1 1"></svg>'), '没有用到'],
    ['add9', (n, own, drawn) => (drawn[Object.keys(drawn)[0]] = '<svg viewBox="0 0 1 1"><script>1</script></svg>'), '图 '],
    ['lcm', (n) => (n.quizzes[0].mistakes['gave-gcd'].confusedWith = 'nothing'), '不存在或是自己'],
    ['p012', (n, own, drawn, made) => (made.gone = made['p012-1']), '找不到原题'],
    ['p012', (n, own, drawn, made) => (made['p012-1'].hint = '[a] − [b] = [a+b]。'), '解析里的算式不对'],
    ['p012', (n, own, drawn, made) => (made['p012-1'].vars = 'a=5~6；b=1；c=1'), '只变得出 2 道'],
    ['p012', (n, own, drawn, made) => (made['p012-1'].vars = 'a=1~2；b=3~4；c=5'), '一道题也出不了'],
  ])('%s 改坏以后能查出来', (id, change, message) => expect(changed(id, change)).toContain(message));

  const question = (prompt, values, right) => ({ prompt, options: values.map((value) => ({ value, correct: value === right })) });

  it.each([
    ['认不出的题干', question('天上有几颗星？', ['1', '2', '3', '4'], '1')],
    ['答案错了', question('2 + 3 = （ ）', ['4', '5', '6', '7'], '6')],
    ['两个正确答案', question('下面哪个是真分数？', ['{1/2}', '{2/3}', '{4/3}', '{5/3}'], '{1/2}')],
    ['选项相等', question('{1/6} + {2/6} = （ ）', ['{3/6}', '{2/4}', '{5/6}', '{1/6}'], '{3/6}')],
    ['最简分数没约分', question('{1/6} + {2/6} = （ ）\n结果写成最简分数', ['{3/6}', '{1/2}', '{5/6}', '{1/6}'], '{3/6}')],
    ['小数点点错', question('2.4 × 0.8 = （ ）', ['19.2', '1.92', '0.192', '1.91'], '19.2')],
    ['近似数少写了末尾的 0', question('2.96，保留一位小数约是（ ）', ['3', '3.0', '2.9', '2.96'], '3')],
    ['方程解错', question('3x + 5 = 20，x = （ ）', ['15', '5', '4', '6'], '15')],
    ['选了错的方程', question('公鸡有 x 只，母鸡有 20 只，母鸡比公鸡的 3 倍多 5 只。下面哪个方程是对的？', ['3x + 5 = 20', '3x − 5 = 20', '3(x + 5) = 20', 'x + 3 + 5 = 20'], '3x − 5 = 20')],
    ['数对写反', question('第 3 列第 2 行，用数对表示是（ ）', ['(3, 2)', '(2, 3)', '(1, 2)', '(3, 3)'], '(2, 3)')],
    ['两种球一样多', question('盒子里有 3 个红球、3 个蓝球和 1 个白球，任意摸出一个，摸到哪种球的可能性最大？', ['红球', '蓝球', '白球', '绿球'], '红球')],
    ['栽树不能整除', question('在一条长 21 米的小路一边栽树，每隔 5 米栽一棵（两端都栽），一共要栽几棵？', ['4', '5', '6', '7'], '5')],
    ['面积题没有配图', question('三角形的底是 6 厘米，高是 4 厘米，面积是（ ）平方厘米', ['24', '12', '10', '11'], '12')],
    ['只有三个选项', question('2 + 3 = （ ）', ['4', '5', '6'], '5')],
  ])('验算能发现：%s', (_, bad) => expect(verifyQuestion(bad)).toBeTruthy());

  it('要求最简分数时，没约分的写法可以作错误选项', () => {
    expect(verifyQuestion(question('{1/6} + {2/6} = （ ）\n结果写成最简分数', ['{3/6}', '{1/2}', '{5/6}', '{1/6}'], '{1/2}'))).toBeNull();
  });
});

describe('知识讲解', () => {
  it('讲解里的等式逐个验算，算错的指出来', () => {
    expect(wrongSums('（3 + 5）× 6 ÷ 2 = 24，1.6 × 0.7 = 1.12，长方形的面积 = 长 × 宽。')).toEqual([]);
    expect(wrongSums('6 × 3 = 19（平方厘米）。')).toEqual(['6 × 3 = 19']);
    expect(wrongSums('{1/4} + {2/4} = {3/4}，17 ÷ 5 = 3……2，25% = 0.25，3.5 ＞ 3.15，9 + 4 = 10 + 3 = 13，□ + 130 = 400。')).toEqual([]);
    expect(wrongSums('{1/4} + {2/4} = {3/8}，17 ÷ 5 = 2……7，3.5 ＜ 3.15。')).toEqual(['{1/4} + {2/4} = {3/8}', '17 ÷ 5 = 2……7', '3.5 ＜ 3.15']);
  });

  it('每个知识点都要有讲解，数学的要点用原来的；写了的就要写全', () => {
    const part = (title, text) => ({ title, text });
    const nodes = [{ id: 'a', keyPoints: ['能找到底和高'] }];
    const sources = { ti: { name: '题目', where: '本仓库' } };
    const lesson = [part('公式是什么', '底乘高。'), part('为什么', '能拼成长方形。'), part('怎么算', '找到底和高。')];
    const good = { a: { keywords: ['底', '高', '长方形'], lesson } };
    const uses = { a: [['ti'], ['ti'], ['ti']] };
    expect(checkLessons(nodes, good, { sources, uses }, true)).toEqual(['知识讲解 a：要点要两到四条']);
    nodes[0].keyPoints.push('能说出为什么');
    expect(checkLessons(nodes, good, { sources, uses }, true)).toEqual([]);
    expect(checkLessons(nodes, good, { sources, uses: { a: [['ti'], [], ['ti']] } }, true)).toEqual(['知识讲解 a：“为什么”没写出处']);
    expect(checkLessons([...nodes, { id: 'b', keyPoints: ['能算面积'] }], good, { sources, uses }, true)).toEqual(['知识讲解 b：还没有写']);
  });
});

describe('固定的题变成换数的题', () => {
  const own = (prompt, answer, hint) => ({ id: 'x', prompt, answer, wrong: [], hint });

  it('照解析里的算式推出答案；推不出来、不用换的都说清楚', () => {
    const made = deriveFormulas(own('9 个苹果，吃了 2 个，又买来 5 个。现在有几个？', '12', '9 − 2 = 7，7 + 5 = 12。'));
    expect(made).toMatchObject({ prompt: '[a] 个苹果，吃了 [b] 个，又买来 [c] 个。现在有几个？', answer: '[(a-b)+c]', hint: '[a] − [b] = [a-b]，[a-b] + [c] = [(a-b)+c]。' });
    expect(deriveFormulas(own('6 个苹果和 3 个梨，哪一样贵？', '20', '不好说。')).problem).toBeTruthy();
    expect(deriveFormulas(own('下面哪个是圆？', '球', '')).same).toBe(true);
  });

  it('照顺序写明每个数怎么算；个数对不上就说', () => {
    const question = own('把 {3/4} 升平均倒进 2 个杯子。每杯多少升？', '{3/8}', '{3/4} ÷ 2 = {3/8}。');
    expect(applyMarks(question, 'a:b c | a/(b*c) | a:b c a:b*c')).toEqual({ prompt: '把 {[a]/[b]} 升平均倒进 [c] 个杯子。每杯多少升？', answer: '[a/(b*c)]', hint: '{[a]/[b]} ÷ [c] = {[a]/[b*c]}。' });
    expect(applyMarks(question, 'a | a | a').problem).toMatch('prompt 里有 2 个');
  });

  it('代回原来的数认得出；换了数以后算得出答案', () => {
    const made = { ...varied['p012-1'] };
    const original = questions.p012.find(({ id }) => id === 'p012-1');
    expect(fitsOriginal(original, made)).toBe(true);
    expect(fitsOriginal({ ...original, answer: '100' }, made)).toBe(false);
    expect(answerFor({ ...made, prompt: '[a] 减 [b] 再减 [c]' }, '9 减 1 再减 6')).toBe('2');
    expect(answerFor(made, '别的题')).toBeUndefined();
  });
});
