// 自带内容里要事先合成声音的话：英语的单词、句子、短文、听力和英文答案，语文的字词、诗文
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const json = (path) => JSON.parse(readFileSync(new URL(`../packages/content/${path}`, import.meta.url), 'utf8'));
/** 设置页“听一句试试”读的 */
const TRY = { zh: '你好，我们一起去看星星吧！', en: "What's he like? He's clever and hard-working." };
const isEnglish = (text) => /[a-z]{3,}/.test(text) && !/[\u4e00-\u9fff]/.test(text);
/** 和 apps/web/src/usecases/speech.ts 里的一样 */
export const voiceKey = (text) => text.trim().replace(/’/g, "'");

export function voiceTexts() {
  const english = json('english/nodes.json');
  const chinese = json('chinese/nodes.json');
  const en = [
    TRY.en,
    ...english.flatMap(({ words = [], sentences = [], passage = [] }) => [
      ...words.flatMap((word) => [word.en, ...(word.example ? [word.example.en] : [])]),
      ...[...sentences, ...passage].map((one) => one.en),
    ]),
    ...Object.values(json('english/questions.json')).flat().flatMap(({ say, answer }) => [...(say ? [say] : []), ...(isEnglish(answer) ? [answer] : [])]),
  ];
  const zh = [
    TRY.zh,
    ...chinese.flatMap(({ chars = [], phrases = [], recite }) => [
      ...chars.map(({ word }) => word),
      ...phrases.map(({ text }) => text),
      ...(recite ? [recite.title, recite.author.replace(/\s/g, '，'), ...recite.lines.map(({ text }) => text)] : []),
    ]),
  ];
  return { zh: [...new Set(zh.map(voiceKey))], en: [...new Set(en.map(voiceKey))] };
}

/** 课本写明的读音，合成时拿来核对和改正 */
export const readings = () =>
  Object.fromEntries(json('chinese/nodes.json').flatMap(({ chars = [], phrases = [] }) => [...phrases.map(({ text, pinyin }) => [text, pinyin]), ...chars.map(({ char, pinyin, word }) => [word, { char, pinyin }])]));

/** 声音包开头的目录：里面有哪些话 */
function packTexts(file) {
  const bytes = readFileSync(new URL(`../apps/web/public/voices/${file}`, import.meta.url));
  return new Set(Object.keys(JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32LE(0)).toString('utf8'))));
}

/** 还没有合成的 */
export function missingVoices() {
  const { zh, en } = voiceTexts();
  const list = JSON.parse(readFileSync(new URL('../apps/web/src/usecases/voices.json', import.meta.url), 'utf8'));
  const missing = Object.entries(list).flatMap(([name, { file }]) => {
    const texts = packTexts(file);
    return (name.startsWith('zh') ? zh : en).filter((text) => !texts.has(text));
  });
  return [...new Set(missing)];
}

/** 读音表里的每一条都要对得上自带的内容，不然改了等于没改 */
export function readingProblems() {
  const { zh, en } = voiceTexts();
  const table = json('voice-readings.json');
  return [
    ...Object.entries(table.zh).flatMap(([text, split]) => [
      ...(zh.includes(text) ? [] : [`voice-readings.json：没有“${text}”这句`]),
      ...(split.replace(/\/|\([^)]*\)/g, '') === text ? [] : [`voice-readings.json：“${split}”和原句的字不一样`]),
    ]),
    ...Object.entries(table.en).flatMap(([text, both]) => [
      ...(en.includes(text) ? [] : [`voice-readings.json：没有“${text}”这句`]),
      ...['us', 'gb'].filter((accent) => both[accent]?.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') !== text).map((accent) => `voice-readings.json：“${text}”的 ${accent} 和原句不一样`),
    ]),
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === '--json') console.log(JSON.stringify({ ...voiceTexts(), readings: readings(), /** 平常说话，照常读轻声 */ casual: [TRY.zh] }));
