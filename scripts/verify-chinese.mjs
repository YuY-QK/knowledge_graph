// 独立验算语文题：不用出题的代码，只看题目写了什么、资料里是什么
const han = (text) => [...text].filter((char) => /\p{Script=Han}/u.test(char));
const noMark = (text) => han(text).join('');
/** 从字块里拿得出这些字 */
const holds = (tiles, need) => {
  const left = [...tiles];
  return need.every((one) => {
    const at = left.indexOf(one);
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
};

function verifyChar({ prompt, options, write }, { char, pinyin, word, near }, right) {
  const [, kind, asked] = /^(看拼音，把缺的字写出来|选出正确的字)：(.+)$/.exec(prompt) ?? [];
  if (!kind) return '题干认不出来';
  if (asked.includes(char) || asked.replace(`（${pinyin}）`, char) !== word || right !== char) return '答案和字表对不上';
  if (kind.startsWith('看')) return write === char && options.length === 1 ? null : '手写的题没写清楚写哪个字';
  if (write !== undefined || options.length < 2) return '选项太少';
  return options.every(({ value, correct }) => correct || near.includes(value)) ? null : '选项不在形近字里';
}

function verifyLine({ prompt, options, cloze, tiles }, { title, lines }, at, right) {
  const line = lines[at];
  const texts = lines.map((one) => one.text);
  if (prompt === `“${noMark(line.text)}”是什么意思？`) {
    if (right !== line.means || options.length < 2) return '意思对不上';
    return options.every(({ value, correct }) => lines.some((one) => one.means === value) && (correct || value !== line.means)) ? null : '错误选项也对';
  }
  if (prompt === `把《${title}》的句子排好顺序。`) {
    if (right !== texts.join('') || cloze.split('\n').length !== lines.length || /[^_\n]/.test(cloze)) return '顺序对不上';
    return tiles.length === lines.length && holds(tiles, texts) && tiles.join('') !== right ? null : '句子不全，或者没有打乱';
  }
  const neighbour = /^“(.+)”的(下|上)一句是什么？$/.exec(prompt);
  if (neighbour) {
    const from = lines[neighbour[2] === '下' ? at - 1 : at + 1];
    if (!from || noMark(from.text) !== neighbour[1] || /\p{Script=Han}/u.test(cloze)) return '上下句对不上';
  } else if (prompt !== `把《${title}》的这一句补完整。`) return '题干认不出来';
  if (right !== line.text || options.length !== 1 || cloze.length !== right.length || !cloze.includes('_')) return '答案和原文对不上';
  const hidden = [...cloze].flatMap((char, i) => (char === '_' ? [right[i]] : char === right[i] ? [] : [null]));
  if (hidden.includes(null)) return '没挖掉的字和原文不一样';
  return holds(tiles, hidden) && tiles.length > hidden.length ? null : '字块不够，或者没有混进别的字';
}

/** 一道自动出的语文题对不对，不对时说明原因 */
export function verifyChinese(question, { chars = [], recite }) {
  const { options, source } = question;
  const right = options.filter(({ correct }) => correct);
  if (right.length !== 1) return '标记为正确的选项不是 1 个';
  if (new Set(options.map(({ value }) => value)).size !== options.length) return '选项重复';
  if (source && 'char' in source && chars[source.char]) return verifyChar(question, chars[source.char], right[0].value);
  if (source && 'line' in source && recite?.lines[source.line]) return verifyLine(question, recite, source.line, right[0].value);
  return '不知道问的是哪一个';
}
