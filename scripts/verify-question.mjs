// 独立验算：只看题干文字和插图参数，重新算出答案。
// 故意不引用 packages/templates 里的任何计算，两边各写一遍才能互相核对。
// 加了新的题干写法，要在这里加一条；认不出来的题干算失败。

const FRACTION = /^\{(\d+)\/(\d+)\}$/;
const F = '\\{(\\d+)/(\\d+)\\}';

function hcf(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}
const multiple = (a, b) => (a / hcf(a, b)) * b;

/** 整数、小数或分数读成 { n, d }；其他文字返回 null */
function read(text) {
  const decimal = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (decimal) return { n: Number(decimal[1] + (decimal[2] ?? '')), d: 10 ** (decimal[2]?.length ?? 0), plain: true };
  const match = FRACTION.exec(text);
  return match && Number(match[2]) ? { n: Number(match[1]), d: Number(match[2]), plain: false } : null;
}
const same = (x, n, d) => x !== null && x.n * d === n * x.d;
const lowest = (x) => x !== null && (x.plain || (x.d > 1 && hcf(x.n, x.d) === 1));
/** 值等于 n/d */
const equals = (n, d = 1) => (x) => same(x, n, d);

/** 算出一个算式的值，支持小数、加减乘除、一层括号和代入字母；3a 这样连写的算乘法 */
function evaluate(text, letters = {}) {
  const tokens = text
    .replace(/(\d|\))\s*(?=[a-z(])/g, '$1 × ')
    .match(/\d+(?:\.\d+)?|[a-z]|[+−×÷()]/g);
  let at = 0;
  const value = () => {
    const token = tokens[at++];
    if (token !== '(') return token in letters ? { n: letters[token], d: 1 } : read(token);
    const inside = sum();
    at++;
    return inside;
  };
  const product = () => {
    let x = value();
    while (tokens[at] === '×' || tokens[at] === '÷') {
      const times = tokens[at++] === '×';
      const y = value();
      x = times ? { n: x.n * y.n, d: x.d * y.d } : { n: x.n * y.d, d: x.d * y.n };
    }
    return x;
  };
  const sum = () => {
    let x = product();
    while (tokens[at] === '+' || tokens[at] === '−') {
      const sign = tokens[at++] === '+' ? 1 : -1;
      const y = product();
      x = { n: x.n * y.d + sign * y.n * x.d, d: x.d * y.d };
    }
    return x;
  };
  return sum();
}

/** n/d 四舍五入到 keep 位小数，写成文字，末尾的 0 保留 */
function rounded({ n, d }, keep) {
  const [top, bottom] = [BigInt(n) * 10n ** BigInt(keep), BigInt(d)];
  const whole = top / bottom + ((top % bottom) * 2n >= bottom ? 1n : 0n);
  const text = whole.toString().padStart(keep + 1, '0');
  return keep ? `${text.slice(0, -keep)}.${text.slice(-keep)}` : text;
}

/** 选项要和这段文字一模一样 */
const exactly = (answer) => (_, text) => text === answer;
/** 式子在几个不同的 a 上都和正确的式子相等 */
const sameFormula = (answer) => (_, text) =>
  [97, 360].every((a) => {
    const [x, y] = [evaluate(text, { a }), evaluate(answer, { a })];
    return x.n * y.d === y.n * x.d;
  });
/** 代入 x 后，方程两边相等 */
function holds(equation, x) {
  const [left, right] = equation.split(' = ').map((side) => evaluate(side, { x }));
  return left.n * right.d === right.n * left.d;
}

const cash = (v) => v.yuan10 * 100 + v.yuan5 * 50 + v.yuan1 * 10 + v.jiao5 * 5 + v.jiao1;
/** 几元几角写成多少角；写得不规范（比如 12 角）返回 NaN */
function jiao(text) {
  const m = /^(?:(\d+) 元)?(?: ?([1-9]) 角)?$/.exec(text);
  return m && text ? Number(m[1] ?? 0) * 10 + Number(m[2] ?? 0) : Number.NaN;
}
const worth = (total) => (_, text) => jiao(text) === total;

/** 盒子里各种球的个数 */
const balls = (story) => Object.fromEntries([...story.matchAll(/(\d+) 个(.球)/g)].map((m) => [m[2], Number(m[1])]));
/** 按个数挑出唯一的一种球 */
function onlyBall(story, choose) {
  const box = balls(story);
  const best = choose(...Object.values(box));
  const names = Object.keys(box).filter((name) => box[name] === best);
  return names.length === 1 ? exactly(names[0]) : null;
}

const SHAPE_NAMES = { rectangle: '长方形', square: '正方形', triangle: '三角形', circle: '圆', parallelogram: '平行四边形' };
const SET_NAMES = { 三角形: 'triangle', 圆: 'circle', 长方形: 'rectangle' };
/** 题干写的长度要和图上标的一致 */
const drawnAs = (v, shape, sizes) => v?.type === 'plane-shape' && v.shape === shape && v.measured === true && Object.entries(sizes).every(([key, size]) => v[key] === Number(size));

const PLACES = { 整数: 0, 一位小数: 1, 两位小数: 2, 三位小数: 3 };
/** 植树问题：n 个间隔对应的棵数 */
const TREES = { 两端都栽: 1, 只栽一端: 0, 两端都不栽: -1 };

/** 空的那个数代进去，要正好是一种规律：差一样、差每次多 1，或者每次乘同一个数 */
const sequenceRule = (items) => (x) => {
  if (x === null || x.d !== 1) return false;
  const all = items.map((n) => n ?? x.n);
  const gaps = all.slice(1).map((n, i) => n - all[i]);
  const known = (list) => list.every((n) => n === list[0]);
  if (known(gaps) && gaps[0] !== 0) return true;
  if (known(gaps.slice(1).map((n, i) => n - gaps[i])) && gaps[1] - gaps[0] === 1) return true;
  return all[0] > 0 && known(all.slice(1).map((n, i) => n / all[i])) && all[1] / all[0] > 1;
};
/** 找最短的一组，按它接着排 */
const nextSymbol = (items) => {
  const size = [1, 2, 3].find((n) => items.every((one, i) => one === items[i % n]));
  return items[items.length % size];
};
const CHART_ITEMS = {
  fruit: '苹果 香蕉 梨 桃子 葡萄 西瓜', sport: '跑步 跳绳 游泳 踢球 打球 骑车', week: '周一 周二 周三 周四 周五 周六', month: '1月 2月 3月 4月 5月 6月',
};
/** 图上每一项的名字和数；有一样多的就分不出最多最少，算题目有问题 */
const chartRule = (v, use) => {
  if (v?.type !== 'chart') return null;
  const all = CHART_ITEMS[v.theme].split(' ').slice(0, v.count).map((name, i) => [name, v[`v${i + 1}`]]);
  return new Set(all.map(([, n]) => n)).size === all.length ? use(all) : null;
};

/** 插图里能数出来的圆点数 */
const dotCount = (v) => v.count * (v.groups ?? 1) + (v.second ?? 0);

// 每条规则返回一个判断选项对不对的函数，参数是选项的值和原文；题目本身有问题时返回 null。
// 第三项写 TEXT 的，选项可以是文字，不要求都是数。
const TEXT = 'text';
const RULES = [
  [/^数一数，一共有几个圆点？$/, (m, v) => (v?.type === 'dots' ? equals(dotCount(v)) : null)],
  [/^(\d+) 可以分成 (\d+) 和（ ）$/, (m) => equals(m[1] - m[2])],
  [/^1 个十和 (\d+) 个一，合起来是（ ）$/, (m) => equals(10 + Number(m[1]))],
  [/^(\d+) 里面有 1 个十和几个一？$/, (m) => equals(m[1] - 10)],
  [
    /^(\d+) ([+−×]) (\d+) = （ ）$/,
    (m, v) => {
      const [a, b] = [Number(m[1]), Number(m[3])];
      // 图上画的数要和题干一致
      if (v?.type === 'dots' && !(v.count === a && v.second === b)) return null;
      if (v?.type === 'ten-frame' && !(v.a === a && v.b === b)) return null;
      return equals(m[2] === '+' ? a + b : m[2] === '−' ? a - b : a * b);
    },
  ],
  [/^(\d+) (?:个桃|块糖|个本子)，平均分给 (\d+) (?:只小猴|个小朋友|个同学)，(?:每只|每人)分几[个块]？$/, (m) => (m[1] % m[2] === 0 ? equals(m[1] / m[2]) : null)],
  [/^涂色部分是整个圆的几分之几？$/, (m, v) => (v?.type === 'fraction-circle' ? equals(v.shaded, v.parts) : null)],
  [
    new RegExp(`^${F} ([+−]) ${F}(?: ([+−]) ${F})? = （ ）(\\n结果写成最简分数)?$`),
    (m) => {
      let [n, d] = [Number(m[1]), Number(m[2])];
      for (const i of [3, 6]) {
        if (!m[i]) continue;
        const [sign, top, bottom] = [m[i] === '+' ? 1 : -1, Number(m[i + 1]), Number(m[i + 2])];
        [n, d] = [n * bottom + sign * top * d, d * bottom];
      }
      return m[9] ? (x) => same(x, n, d) && lowest(x) : equals(n, d);
    },
  ],
  [/^下面哪个数是 (\d+) 的倍数？$/, (m) => (x) => x !== null && x.n % (x.d * m[1]) === 0],
  [/^下面哪个数是 (\d+) 的因数？$/, (m) => (x) => x !== null && x.d === 1 && m[1] % x.n === 0],
  [
    /^(\d+) 和 (\d+) 的最小公倍数是（ ）$/,
    (m) => {
      let value = 1;
      while (value % m[1] || value % m[2]) value++;
      return equals(value);
    },
  ],
  [
    /^(\d+) 和 (\d+) 的最大公因数是（ ）$/,
    (m) => {
      let value = Math.min(m[1], m[2]);
      while (m[1] % value || m[2] % value) value--;
      return equals(value);
    },
  ],
  [new RegExp(`^${F} 的分数单位是（ ）$`), (m) => equals(1, Number(m[2]))],
  [new RegExp(`^${F} 里面有几个 ${F}？$`), (m) => (m[3] === '1' && m[2] === m[4] ? equals(Number(m[1])) : null)],
  [/^把 (\d+) 个苹果平均分成 (\d+) 份，每份是这些苹果的几分之几？$/, (m) => (m[1] % m[2] === 0 ? equals(1, Number(m[2])) : null)],
  [/^下面哪个是(真|假)分数？$/, (m) => (x) => x !== null && !x.plain && (m[1] === '真' ? x.n < x.d : x.n >= x.d)],
  [new RegExp(`^${F} = \\{\\?/(\\d+)\\}，方框里填几？$`), (m) => ((m[1] * m[3]) % m[2] === 0 ? equals((m[1] * m[3]) / m[2]) : null)],
  [new RegExp(`^把 ${F} 约成最简分数$`), (m) => (x) => same(x, Number(m[1]), Number(m[2])) && lowest(x)],
  [
    new RegExp(`^把 ${F} 和 ${F} 通分，最小的公分母是（ ）$`),
    (m) => (hcf(Number(m[1]), Number(m[2])) === 1 && hcf(Number(m[3]), Number(m[4])) === 1 ? equals(multiple(Number(m[2]), Number(m[4]))) : null),
  ],
  // 比大小、数的组成
  [/^下面哪个数最(大|小)？$/, (m, v, values) => equals((m[1] === '大' ? Math.max : Math.min)(...values.map((x) => x.n)))],
  [/^比 (\d+) (大|小) 1 的数是（ ）$/, (m) => equals(Number(m[1]) + (m[2] === '大' ? 1 : -1))],
  [/^(\d) 个十和 (\d) 个一，合起来是（ ）$/, (m) => equals(Number(m[1] + m[2]))],
  [/^(\d) 个十是（ ）$/, (m) => equals(Number(`${m[1]}0`))],
  [/^(\d)(\d) 里面有（ ）个十和 (\d) 个一$/, (m) => (m[2] === m[3] ? equals(Number(m[1])) : null)],
  [/^(\d)(\d) 里的“(\d)”表示（ ）$/, (m) => (m[1] !== m[2] && [m[1], m[2]].includes(m[3]) ? exactly(`${m[3]} 个${m[3] === m[1] ? '十' : '一'}`) : null), TEXT],
  [/^1 竖条是 10 个，图上一共有多少个？$/, (m, v) => (v?.type === 'tens-and-ones' ? equals(v.tens * 10 + v.ones) : null)],
  // 人民币
  [/^(\d+) 元 = （ ）角$/, (m) => equals(Number(`${m[1]}0`))],
  [/^(\d+)0 角 = （ ）元$/, (m) => equals(Number(m[1]))],
  [/^(\d+) 元 (\d) 角 = （ ）角$/, (m) => equals(Number(m[1] + m[2]))],
  [/^(\d+) 角 = （ ）$/, (m) => worth(Number(m[1])), TEXT],
  [/^图上一共有多少钱？$/, (m, v) => (v?.type === 'money' ? worth(cash(v)) : null), TEXT],
  // 一步应用题
  [/^停车场有 (\d+) 辆车，又开来 (\d+) 辆，现在有几辆车？$/, (m) => equals(Number(m[1]) + Number(m[2]))],
  [/^有 (\d+) 个苹果，吃了 (\d+) 个，还剩几个？$/, (m) => equals(m[1] - m[2])],
  [/^一本书看了 (\d+) 页，还剩 (\d+) 页，这本书一共有几页？$/, (m) => equals(Number(m[1]) + Number(m[2]))],
  [/^小明有 (\d+) 张贴纸，小红有 (\d+) 张，小明比小红多几张？$/, (m) => equals(m[1] - m[2])],
  [/^小明有 (\d+) 张贴纸，小红比小明(多|少) (\d+) 张，小红有几张？$/, (m) => equals(Number(m[1]) + (m[2] === '多' ? 1 : -1) * m[3])],
  [/^一本书 (\d+) 元，付了 (\d+) 元，应该找回几元？$/, (m) => equals(m[2] - m[1])],
  // 小数
  [/^([\d.]+(?: [+−×÷] [\d.]+)+) = （ ）$/, (m) => ((x) => equals(x.n, x.d))(evaluate(m[1]))],
  [/^([\d.]+(?: [×÷] [\d.]+)?)(?: 的[积商])?，保留(整数|.位小数)约是（ ）$/, (m) => exactly(rounded(evaluate(m[1]), PLACES[m[2]]))],
  [/^下面哪个是循环小数？$/, () => (_, text) => /^\d+\.\d*?(\d+?)\1+……$/.test(text), TEXT],
  [/^(\d+\.\d+)…… 的循环节是（ ）$/, (m) => ((cycle) => cycle && exactly(cycle[1]))(/^\d+\.\d*?(\d+?)\1+$/.exec(m[1]))],
  // 用字母表示和解方程
  [/^一支铅笔 (\d+) 元，买 a 支要付（ ）元$/, (m) => sameFormula(`a × ${m[1]}`), TEXT],
  [/^小明今年 a 岁，姐姐比他大 (\d+) 岁，姐姐今年（ ）岁$/, (m) => sameFormula(`${m[1]} + a`), TEXT],
  [/^一根绳子长 a 米，用去 (\d+) 米，还剩（ ）米$/, (m) => sameFormula(`a − ${m[1]}`), TEXT],
  [/^a 块糖平均分给 (\d+) 个小朋友，每人分（ ）块$/, (m) => sameFormula(`a ÷ ${m[1]}`), TEXT],
  [/^当 a = (\d+) 时，(.+) = （ ）$/, (m) => ((x) => equals(x.n, x.d))(evaluate(m[2], { a: Number(m[1]) }))],
  [/^(.*x.* = \d+)，x = （ ）$/, (m) => (x) => x !== null && x.d === 1 && holds(m[1], x.n)],
  [
    /^公鸡有 x 只，母鸡有 (\d+) 只，母鸡比公鸡的 (\d+) 倍(多|少) (\d+) 只。下面哪个方程是对的？$/,
    (m) => {
      const x = (m[1] - (m[3] === '多' ? m[4] : -m[4])) / m[2];
      return Number.isInteger(x) && x > 0 ? (_, text) => holds(text, x) : null;
    },
    TEXT,
  ],
  [/^母鸡有 (\d+) 只，比公鸡的 (\d+) 倍(多|少) (\d+) 只，公鸡有几只？$/, (m) => equals(m[1] - (m[3] === '多' ? m[4] : -m[4]), Number(m[2]))],
  // 图形和面积
  [/^这是什么图形？$/, (m, v) => (v?.type === 'plane-shape' && SHAPE_NAMES[v.shape] ? exactly(SHAPE_NAMES[v.shape]) : null), TEXT],
  [/^图上有几个(三角形|圆|长方形)？$/, (m, v) => (v?.type === 'shape-set' ? equals(v[SET_NAMES[m[1]]]) : null)],
  [
    /^(平行四边形|三角形)的底是 (\d+) 厘米，高是 (\d+) 厘米，面积是（ ）平方厘米$/,
    (m, v) => {
      const triangle = m[1] === '三角形';
      return drawnAs(v, triangle ? 'triangle' : 'parallelogram', { base: m[2], height: m[3] }) ? equals(m[2] * m[3], triangle ? 2 : 1) : null;
    },
  ],
  [
    /^梯形的上底是 (\d+) 厘米，下底是 (\d+) 厘米，高是 (\d+) 厘米，面积是（ ）平方厘米$/,
    (m, v) => (drawnAs(v, 'trapezoid', { top: m[1], base: m[2], height: m[3] }) ? equals((Number(m[1]) + Number(m[2])) * m[3], 2) : null),
  ],
  [/^图形由一个长方形和一个三角形组成，面积是（ ）平方厘米$/, (m, v) => (drawnAs(v, 'composite', {}) ? equals(v.base * v.height * 2 + v.base * v.top, 2) : null)],
  [/^(平行四边形|三角形)的面积是 ([\d.]+) 平方厘米，底是 (\d+) 厘米，高是（ ）厘米$/, (m) => equals(m[2] * (m[1] === '三角形' ? 2 : 1), Number(m[3]))],
  [/^梯形的面积是 ([\d.]+) 平方厘米，上底是 (\d+) 厘米，下底是 (\d+) 厘米，高是（ ）厘米$/, (m) => equals(m[1] * 2, Number(m[2]) + Number(m[3]))],
  // 位置、可能性、植树
  [/^图上的圆点用数对表示是（ ）$/, (m, v) => (v?.type === 'grid' ? exactly(`(${v.column}, ${v.row})`) : null), TEXT],
  [/^第 (\d+) 列第 (\d+) 行，用数对表示是（ ）$/, (m) => exactly(`(${m[1]}, ${m[2]})`), TEXT],
  [/^数对 \((\d+), (\d+)\) 表示（ ）$/, (m) => exactly(`第 ${m[1]} 列第 ${m[2]} 行`), TEXT],
  [/^盒子里有 (.+)，任意摸出一个，摸到哪种球的可能性最(大|小)？$/, (m) => onlyBall(m[1], m[2] === '大' ? Math.max : Math.min), TEXT],
  [/^盒子里有 (.+)，任意摸出一个，不可能摸到哪种球？$/, (m) => ((box) => (_, text) => !(text in box))(balls(m[1])), TEXT],
  [
    /^在一条长 (\d+) 米的小路一边栽树，每隔 (\d+) 米栽一棵（(.+)），一共要栽几棵？$/,
    (m) => (m[1] % m[2] === 0 && m[3] in TREES ? equals(m[1] / m[2] + TREES[m[3]]) : null),
  ],
  [/^一个圆形池塘的一周长 (\d+) 米，沿着一周每隔 (\d+) 米栽一棵树，一共要栽几棵？$/, (m) => (m[1] % m[2] === 0 ? equals(m[1] / m[2]) : null)],
  // 找规律、长方体、统计图
  [/^找规律填数：(.+)$/, (m) => sequenceRule(m[1].split('、').map((x) => (x === '（ ）' ? null : Number(x))))],
  [/^接着画，下一个是什么？\n(.+) （ ）$/, (m) => exactly(nextSymbol(m[1].split(' '))), TEXT],
  [
    /^(长方体的长是 (\d+) 厘米，宽是 (\d+) 厘米，高是 (\d+)|正方体的棱长是 (\d+)) 厘米，(体积是|表面积是|所有的棱加起来长)（ ）(立方厘米|平方厘米|厘米)$/,
    (m, v) => {
      const [a, b, c] = m[5] ? [m[5], m[5], m[5]].map(Number) : [m[2], m[3], m[4]].map(Number);
      if (v?.type !== 'solid-shape' || v.length !== a || v.width !== b || v.height !== c) return null;
      if (m[6] === '体积是') return m[7] === '立方厘米' ? equals(a * b * c) : null;
      if (m[6] === '表面积是') return m[7] === '平方厘米' ? equals(a * b * 2 + b * c * 2 + a * c * 2) : null;
      return m[7] === '厘米' ? equals(a * 4 + b * 4 + c * 4) : null;
    },
  ],
  [/^长方体的体积是 (\d+) 立方厘米，长是 (\d+) 厘米，宽是 (\d+) 厘米，高是（ ）厘米$/, (m) => equals(Number(m[1]), m[2] * m[3])],
  [/^看图，哪一项最(多|少)？$/, (m, v) => chartRule(v, (all) => exactly(all.sort((a, b) => (m[1] === '多' ? b[1] - a[1] : a[1] - b[1]))[0][0])), TEXT],
  [/^看图，“(.+)”有（ ）(人|本|吨)$/, (m, v) => chartRule(v, (all) => equals(new Map(all).get(m[1])))],
  [/^看图，“(.+)”比“(.+)”多（ ）(人|本|吨)$/, (m, v) => chartRule(v, (all) => equals(new Map(all).get(m[1]) - new Map(all).get(m[2])))],
  [/^看图，全部加起来一共（ ）(人|本|吨)$/, (_, v) => chartRule(v, (all) => equals(all.reduce((sum, [, n]) => sum + n, 0)))],
  [new RegExp(`^把 ${F} 化成分母是 (\\d+) 的分数$`), (m) => (x) => x !== null && !x.plain && x.d === Number(m[3]) && same(x, Number(m[1]), Number(m[2]))],
];

/** 检查一道自动出的题，返回问题说明；没问题返回 null */
export function verifyQuestion({ prompt, visual, options }) {
  const values = options.map((o) => read(o.value));
  const rule = RULES.find(([pattern]) => pattern.test(prompt));
  if (rule && rule[2] !== TEXT && values.includes(null)) return '有选项不是整数、小数或分数';
  const right = rule?.[1](rule[0].exec(prompt), visual, values);
  if (!right) return '题干认不出来，或者和插图对不上';
  if (options.length !== 4) return `选项有 ${options.length} 个`;
  if (options.filter((o) => o.correct).length !== 1) return '标记为正确的选项不是 1 个';
  const wrongMarks = options.filter((o, i) => Boolean(right(values[i], o.value)) !== o.correct);
  if (wrongMarks.length) return `和验算结果不一致：${wrongMarks.map((o) => o.value).join('、')}`;
  const strict = /最简|保留/.test(prompt);
  for (let i = 0; i < options.length; i++) {
    for (let j = i + 1; j < options.length; j++) {
      const [x, y] = [values[i], values[j]];
      if (options[i].value === options[j].value) return `选项重复：${options[i].value}`;
      // 规定了写法时，和正确答案相等但写法不对的可以作错误选项
      const unlike = strict && (options[i].correct || options[j].correct);
      if (x && y && same(x, y.n, y.d) && !unlike) return `选项相等：${options[i].value} 和 ${options[j].value}`;
    }
  }
  return null;
}
