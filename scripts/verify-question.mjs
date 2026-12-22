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

/** 整数或分数读成 { n, d }；其他文字返回 null */
function read(text) {
  if (/^\d+$/.test(text)) return { n: Number(text), d: 1, plain: true };
  const match = FRACTION.exec(text);
  return match && Number(match[2]) ? { n: Number(match[1]), d: Number(match[2]), plain: false } : null;
}
const same = (x, n, d) => x !== null && x.n * d === n * x.d;
const lowest = (x) => x !== null && (x.plain || (x.d > 1 && hcf(x.n, x.d) === 1));
/** 值等于 n/d */
const equals = (n, d = 1) => (x) => same(x, n, d);

/** 插图里能数出来的圆点数 */
const dotCount = (v) => v.count * (v.groups ?? 1) + (v.second ?? 0);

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
  [new RegExp(`^把 ${F} 化成分母是 (\\d+) 的分数$`), (m) => (x) => x !== null && !x.plain && x.d === Number(m[3]) && same(x, Number(m[1]), Number(m[2]))],
];

/** 检查一道自动出的题，返回问题说明；没问题返回 null */
export function verifyQuestion({ prompt, visual, options }) {
  const rule = RULES.find(([pattern]) => pattern.test(prompt));
  const right = rule?.[1](rule[0].exec(prompt), visual);
  if (!right) return '题干认不出来，或者和插图对不上';
  if (options.length !== 4) return `选项有 ${options.length} 个`;
  const values = options.map((o) => read(o.value));
  if (values.includes(null)) return '有选项不是整数或分数';
  if (options.filter((o) => o.correct).length !== 1) return '标记为正确的选项不是 1 个';
  const wrongMarks = options.filter((o, i) => Boolean(right(values[i])) !== o.correct);
  if (wrongMarks.length) return `和验算结果不一致：${wrongMarks.map((o) => o.value).join('、')}`;
  const strict = prompt.includes('最简');
  for (let i = 0; i < options.length; i++) {
    for (let j = i + 1; j < options.length; j++) {
      const [x, y] = [values[i], values[j]];
      if (options[i].value === options[j].value) return `选项重复：${options[i].value}`;
      // 要求最简分数时，和正确答案相等的未约分写法可以作错误选项
      const unreduced = strict && (options[i].correct || options[j].correct);
      if (same(x, y.n, y.d) && !unreduced) return `选项相等：${options[i].value} 和 ${options[j].value}`;
    }
  }
  return null;
}
