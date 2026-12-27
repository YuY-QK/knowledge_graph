// 独立验算英语题：不用出题的代码，只看题目写了什么、单词表和句子里是什么
const loose = (text) => text.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim();
const bag = (words) => words.map(loose).sort().join('|');
const wordsOf = (text) => text.replace(/[.?!]+$/, '').split(/\s+/);

/** 每种问法：答案要符合什么。item 是题目问的那个词或那句话 */
const RULES = [
  [/^听一听，选出听到的单词。$/, (item, answer, { say }) => say === item.en && answer === item.en],
  [/^听一听，选出这句话的意思。$/, (item, answer, { say }) => say === item.en && answer === item.zh],
  [/^“(.+)”是什么意思？$/, (item, answer, _, [, asked]) => asked === item.en && answer === item.zh],
  [/^“(.+)”用英语怎么说？$/, (item, answer, _, [, asked]) => asked === item.zh && answer === item.en],
  [/^(?:把单词补完整|拼出这个单词)：(.+)$/, (item, answer, { letters }, [, asked]) => {
    if (asked !== item.zh || answer !== item.en || letters?.length !== answer.length || !letters.includes('_')) return false;
    // 没藏起来的字母要和答案一样，藏的只能是字母
    return [...letters].every((char, i) => (char === '_' ? /[a-z]/i.test(answer[i]) : char === answer[i]));
  }],
  [/^连词成句：(.+)$/, (item, answer, { tiles }, [, asked]) => asked === item.zh && answer === item.en && bag(tiles) === bag(wordsOf(answer)) && tiles.join(' ') !== wordsOf(answer).join(' ')],
];

/** 一道自动出的英语题对不对，不对时说明原因。words、sentences 是这个知识点的 */
export function verifyEnglish(question, { words = [], sentences = [] }) {
  const { prompt, options, source, letters, tiles } = question;
  const list = source && 'word' in source ? words : sentences;
  const item = list[source?.word ?? source?.sentence];
  if (!item) return '不知道问的是哪一个';
  const rule = RULES.find(([pattern]) => pattern.test(prompt));
  if (!rule) return '题干认不出来';
  const right = options.filter(({ correct }) => correct);
  if (right.length !== 1) return '标记为正确的选项不是 1 个';
  if (!rule[1](item, right[0].value, question, rule[0].exec(prompt))) return '答案和单词表对不上';
  if (letters !== undefined || tiles !== undefined) return options.length === 1 ? null : '自己写的题不该有错误选项';
  if (options.length < 2 || options.length > 4) return `选项有 ${options.length} 个`;
  if (new Set(options.map(({ value }) => loose(value))).size !== options.length) return '选项重复';
  // 错误选项不能也说得通：同样的意思，或者就是同一个词
  const side = /是什么意思|这句话的意思/.test(prompt) ? 'zh' : 'en';
  for (const { value, correct } of options) {
    if (correct) continue;
    const from = list.filter((one) => one[side] === value);
    if (from.length === 0) return `选项不在单词表里：${value}`;
    if (from.some((one) => one.zh === item.zh || loose(one.en) === loose(item.en))) return `错误选项也对：${value}`;
  }
  return null;
}
