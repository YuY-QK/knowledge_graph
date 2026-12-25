// 把一道写好的题改成数会变的题：给题目里的数起字母，再照解析里的算式，推出答案和解析里每个数怎么算。
// 推不出来就说明原因，不猜。推出来的代回原来的数，要和原题一字不差（由 vary-questions.mjs 检查）。

const NUMBER = /\d+(?:\.\d+)?/g;
const OPS = { '+': '+', '−': '-', '×': '*', '÷': '/' };
const near = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** 一段文字里的算式：[{ parts: [{ value, at } | 运算符 | 括号], results: [{ value, at }], rest? }] */
function equations(text) {
  const found = [];
  // 单位写在得数后面，如“= 7.2（千米）= 7200 米”，连等只认数和算式
  const pattern = /[\d(（][\d.\s+−×÷()（）]*(?:\s*=\s*[\d.]+(?:\s*[+−×÷]\s*[\d.]+)*)+/g;
  for (const match of text.matchAll(pattern)) {
    let from = match.index;
    const sides = match[0].split('=').map((side) => {
      const tokens = [...side.matchAll(/\d+(?:\.\d+)?|[+−×÷]|[()（）]/g)].map((one) => ({ text: one[0].replace('（', '(').replace('）', ')'), at: from + one.index }));
      from += side.length + 1;
      return tokens;
    });
    // “4 + 5 = 9（人），余 2”这样的单独看
    const rest = /^\s*(?:（[^（）]*）)?\s*余 ?(\d+)/.exec(text.slice(match.index + match[0].length));
    found.push({ sides, ...(rest && { rest: { text: rest[1], at: match.index + match[0].length + rest[0].length - rest[1].length } }) });
  }
  return found;
}

const isNumber = (token) => /^\d/.test(token.text);

/** 算式的值；formulaOf 给出每个数写成什么 */
function build(tokens, formulaOf) {
  let at = 0;
  const single = () => {
    const token = tokens[at++];
    if (!token) return null;
    if (token.text === '(') {
      const inside = sum();
      return tokens[at++]?.text === ')' && inside ? { ...inside, formula: `(${inside.formula})`, level: 3 } : null;
    }
    return isNumber(token) ? { value: Number(token.text), formula: formulaOf(token), level: 3 } : null;
  };
  const chain = (next, ops, level) => () => {
    let left = next();
    while (left && ops.includes(tokens[at]?.text)) {
      const op = tokens[at++].text;
      const right = next();
      if (!right) return null;
      const wrap = (one, strict) => (one.level < level || (strict && one.level === level) ? `(${one.formula})` : one.formula);
      const value = { '+': left.value + right.value, '−': left.value - right.value, '×': left.value * right.value, '÷': left.value / right.value }[op];
      left = { value, formula: `${wrap(left, false)}${OPS[op]}${wrap(right, op === '−' || op === '÷')}`, level };
    }
    return left;
  };
  const product = chain(single, ['×', '÷'], 2);
  const sum = chain(product, ['+', '−'], 1);
  const result = sum();
  return result && at === tokens.length ? result : null;
}

/** 一个公式的优先级，代进别的公式时好加括号 */
const levelOf = (formula) => {
  let depth = 0;
  let level = 3;
  for (const c of formula) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (depth === 0 && /[+-]/.test(c)) level = 1;
    if (depth === 0 && /[*/]/.test(c)) level = Math.min(level, 2);
  }
  return level;
};
const plugged = (formula) => (levelOf(formula) < 3 ? `(${formula})` : formula);

/**
 * 返回 { prompt, answer, hint, sample, steps } 或 { problem }。sample 是每个字母原来的数，steps 是推出来的每个得数，好定范围。
 * same 是 true 的，题里的数变了答案也不变，本来就不用换。
 */
export function deriveFormulas(question) {
  const { prompt, answer, hint = '' } = question;
  const places = (text) => [...text.matchAll(NUMBER)].map((m) => ({ text: m[0], at: m.index }));
  // “1 升 = 1000 毫升”是说明，不是题里的数
  const facts = [...prompt.matchAll(/\d+(?:\.\d+)? ?[一-龥]+(?: ?=|等于) ?\d+(?:\.\d+)? ?[一-龥]+/g)].map((m) => [m.index, m.index + m[0].length]);
  const inFact = (at) => facts.some(([from, to]) => at >= from && at < to);
  const given = places(prompt).filter(({ text, at }) => !inFact(at) && text !== '1');

  // 每个数先各起一个记号，用到了才算数
  const known = given.map(({ text, at }, i) => ({ value: text, formula: `<${i}>`, used: false, at, letter: i }));
  const spots = new Map();
  const steps = [];
  const look = (token, use = true) => {
    const all = known.filter(({ value }) => near(Number(value), Number(token.text)));
    if (all.length === 0) return null;
    // 先用刚算出来还没用过的，再用题里还没用过的，都用过就用最近的
    const pick = all.findLast((one) => one.step && !one.used) ?? all.find((one) => !one.used) ?? all.at(-1);
    if (use) pick.used = true;
    return pick;
  };

  const mark = (where, token, formula) => spots.set(`${where}:${token.at}`, formula);
  const learn = (token, formula, where, value = token.text) => {
    if (!known.some((one) => one.formula === formula)) {
      known.push({ value, formula, used: false, step: true });
      steps.push({ value: Number(value), formula });
    }
    mark(where, token, formula);
  };

  // “商 3，余 4”：从题里找出是哪个数除以哪个数
  const divided = /商(?:是)? ?(\d+)，余(?:数是)? ?(\d+)/.exec(answer);
  const division = (quotient, rest) => {
    for (const a of known) for (const b of known) {
      const [x, y] = [Number(a.value), Number(b.value)];
      if (a !== b && a.letter !== undefined && b.letter !== undefined && y > rest && Math.floor(x / y) === quotient && x % y === rest) return [a, b];
    }
    return null;
  };
  if (divided) {
    const pair = division(Number(divided[1]), Number(divided[2]));
    if (!pair) return { problem: '看不出是谁除以谁' };
    for (const one of pair) one.used = true;
    known.push({ value: divided[1], formula: `商(${pair[0].formula},${pair[1].formula})`, used: false, step: true }, { value: divided[2], formula: `余(${pair[0].formula},${pair[1].formula})`, used: false, step: true });
    steps.push({ value: Number(divided[1]), formula: known.at(-2).formula }, { value: Number(divided[2]), formula: known.at(-1).formula, rest: true });
  }

  const read = (text, where) => {
    for (const { sides: written, rest } of equations(text)) {
      // “18 = 12 + 6”反过来看
      const sides = written[0].length === 1 && written[1].length > 1 ? [written[1], written[0], ...written.slice(2)] : written;
      const [left, ...others] = sides;
      const right = others.at(-1);
      const values = sides.map((side) => build(side, () => '0'));
      if (values.some((one) => !one)) continue;
      const total = values[0].value;
      if (rest) {
        // 25 ÷ 7 = 3 余 4
        const [a, , b] = left;
        const [x, y] = [look(a), look(b)];
        if (left.length !== 3 || !x || !y) continue;
        mark(where, a, x.formula);
        mark(where, b, y.formula);
        learn(others[0][0], `商(${x.formula},${y.formula})`, where);
        learn(rest, `余(${x.formula},${y.formula})`, where);
        continue;
      }
      if (!values.every(({ value }) => near(value, total))) continue;
      const numbers = left.filter(isNumber);
      if (left.length === 1) continue;
      const operands = numbers.map((token) => ({ token, found: look(token) }));
      const missing = operands.filter(({ found }) => !found);
      for (const { token, found } of operands) if (found) mark(where, token, found.formula);
      const formulaOf = (token) => plugged(operands.find((one) => one.token === token).found?.formula ?? token.text);
      const single = right.length === 1 ? right[0] : null;
      const total_ = missing.length === 1 && left.length === 3 && single && look(single);
      if (total_) {
        // 5 + 8 = 13：8 和 13 是题里的，反过来求 5
        const [first, op] = left;
        const [c, other] = [plugged(total_.formula), plugged((missing[0].token === first ? operands[1] : operands[0]).found?.formula ?? '')];
        const solved = missing[0].token === first
          ? { '+': `${c}-${other}`, '−': `${c}+${other}`, '×': `${c}/${other}`, '÷': `${c}*${other}` }[op.text]
          : { '+': `${c}-${other}`, '−': `${other}-${c}`, '×': `${c}/${other}`, '÷': `${other}/${c}` }[op.text];
        mark(where, single, total_.formula);
        learn(missing[0].token, solved, where);
        continue;
      }
      const whole = build(left, formulaOf);
      for (const side of others) {
        if (side.length === 1) learn(side[0], whole.formula, where, side[0].text);
        else for (const token of side.filter(isNumber)) {
          const found = look(token);
          if (found) mark(where, token, found.formula);
        }
      }
    }
  };
  read(prompt, 'prompt');
  read(hint, 'hint');

  // 答案和解析里剩下的数：前面算出来过的用算出来的，别的照原样
  const finish = (text, where) => {
    let result = '';
    let from = 0;
    for (const token of places(text)) {
      let formula = spots.get(`${where}:${token.at}`);
      if (formula === undefined) {
        const all = known.filter(({ value }) => value === token.text);
        const best = where === 'answer' ? (all.findLast((one) => one.step) ?? all[0]) : new Set(all.map((one) => one.formula)).size === 1 || where === 'hint' ? all[0] : undefined;
        formula = best?.formula;
        if (best) best.used = true;
        if (!formula && where === 'answer') return null;
      }
      result += text.slice(from, token.at) + (formula === undefined ? token.text : `[${formula}]`);
      from = token.at + token.text.length;
    }
    return result + text.slice(from);
  };
  const right = finish(answer, 'answer') ?? guess();
  if (right === null) return { problem: `答案“${answer}”推不出来` };
  if (!right.includes('[')) return { problem: '答案不随题里的数变', same: true };

  function guess() {
    // 解析里没有算式：两个数只有一种算法得出答案时才用
    if (!/^\d+(?:\.\d+)?$/.test(answer) || given.length !== 2) return null;
    const [x, y] = given.map(({ text }) => Number(text));
    const ways = [['+', x + y], ['-', x - y], ['*', x * y], ['/', x / y]].filter(([, value]) => near(value, Number(answer)));
    if (ways.length !== 1) return null;
    for (const one of known) if (one.letter !== undefined) one.used = true;
    const formula = `<0>${ways[0][0]}<1>`;
    known.push({ value: answer, formula, used: true, step: true });
    steps.push({ value: Number(answer), formula });
    return `[${formula}]`;
  }
  const tip = finish(hint, 'hint');

  // 出现几次的同一个数：有的用到了、有的没用到，是同一个
  const owner = new Map();
  for (const one of known) {
    if (one.letter === undefined) continue;
    if (one.used) owner.set(one.letter, one.letter);
    else {
      const twin = known.find((other) => other.letter !== undefined && other.used && other.value === one.value);
      if (twin) owner.set(one.letter, twin.letter);
    }
  }
  const letterOf = new Map();
  for (const { letter } of known) {
    const to = owner.get(letter);
    if (to !== undefined && !letterOf.has(to)) letterOf.set(to, 'abcdefghijkmnpqrstuvwyz'[letterOf.size]);
  }
  const name = (text) => text.replace(/<(\d+)>/g, (_, i) => letterOf.get(owner.get(Number(i))) ?? '?');
  let body = '';
  let from = 0;
  for (const one of known) {
    if (one.letter === undefined || !owner.has(one.letter)) continue;
    // 题目自己写着“6 + 7 = 13”的，13 是算出来的
    const formula = spots.get(`prompt:${one.at}`) ?? `<${one.letter}>`;
    body += prompt.slice(from, one.at) + `[${name(formula)}]`;
    from = one.at + one.value.length;
  }
  body += prompt.slice(from);
  const sample = {};
  for (const [to, letter] of letterOf) if (new RegExp(`\\[[^\\]]*${letter}[^\\]]*\\]`).test(body)) sample[letter] = known.find((one) => one.letter === to).value;
  const result = { prompt: body, answer: name(right), hint: name(tip), sample, steps: steps.map((one) => ({ ...one, formula: name(one.formula) })) };
  if (Object.keys(sample).length === 0) return { problem: '题里没有会变的数', same: true };
  return result;
}
