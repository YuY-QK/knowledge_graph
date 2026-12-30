export const speechSupported = (): boolean => 'speechSynthesis' in globalThis;

/** 算式换成读得出来的话 */
export const speakable = (text: string): string =>
  text
    .replace(/\{([^{}/]*)\/([^{}/]*)\}/g, (_, top: string, bottom: string) => `${bottom}分之${top === '?' ? '几' : top}`)
    .replace(/（\s*）/g, '几')
    // 前面没有数的“−”是负号
    .replace(/(^|[^\s\d)）a-z])(\s*)−(?=\d)/g, '$1$2负')
    .replace(/\+/g, '加')
    .replace(/−/g, '减')
    .replace(/×/g, '乘')
    .replace(/÷/g, '除以')
    .replace(/=/g, '等于')
    .replace(/_{2,}/g, '，')
    .replace(/\n/g, '。');

/** 要读的一段：英语用英语的声音读 */
export interface Said {
  text: string;
  english?: true;
}

/** 一串英语：字母开头，中间可以有空格、逗号、句点、撇号、连字符 */
const RUN = /[A-Za-z][A-Za-z'’,. -]*[A-Za-z][.?!]?/g;
/** 有三个字母以上的小写词才算英语；cm、kg、pH、A、x 这些照旧用中文的声音读 */
export const isEnglish = (text: string): boolean => /[a-z]{3,}/.test(text) && !/[\u4e00-\u9fff]/.test(text);

/** 中英混着的一段话拆开，各用各的声音 */
export function splitSpeech(text: string): Said[] {
  const parts: Said[] = [];
  const chinese = (piece: string) => /[\p{L}\p{N}]/u.test(piece) && parts.push({ text: piece });
  let at = 0;
  for (const { 0: run, index } of text.matchAll(RUN)) {
    if (!isEnglish(run)) continue;
    chinese(text.slice(at, index));
    parts.push({ text: run, english: true });
    at = index + run.length;
  }
  chinese(text.slice(at));
  return parts;
}

/** 英语读美音还是英音 */
export type Accent = 'us' | 'gb';
let accent: Accent = 'us';
export const setAccent = (next: Accent): void => void (accent = next);

/** 每种口音先用这几个声音；都没有就由设备自己挑。不能随便拿第一个：iPad 上有很多搞怪的声音 */
const VOICES: Record<Accent, { lang: string; names: RegExp }> = {
  us: { lang: 'en-US', names: /^(Samantha|Ava|Allison|Google US English|Microsoft (Aria|Jenny))/ },
  gb: { lang: 'en-GB', names: /^(Daniel|Kate|Serena|Google UK English Female|Microsoft (Sonia|Libby))/ },
};

/** 这台设备能不能读英语。声音列表可能还没到，这时先当作能读 */
export function canHearEnglish(): boolean {
  if (!speechSupported()) return false;
  const voices = speechSynthesis.getVoices();
  return voices.length === 0 || voices.some(({ lang }) => /^en/i.test(lang));
}

function utter({ text, english }: Said, slow: boolean): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(english ? text.replace(/’/g, "'") : speakable(text));
  const voices = speechSynthesis.getVoices();
  if (english) {
    const { lang, names } = VOICES[accent];
    utterance.lang = lang;
    utterance.rate = slow ? 0.55 : 0.85;
    const voice = voices.find((v) => names.test(v.name) && v.lang.replace('_', '-') === lang);
    if (voice) utterance.voice = voice;
    return utterance;
  }
  utterance.lang = 'zh-CN';
  utterance.rate = slow ? 0.6 : 0.9;
  const voice = voices.find((v) => v.localService && /zh[-_]CN/i.test(v.lang));
  if (voice) utterance.voice = voice;
  return utterance;
}

/** 一段接一段地读，先停下正在读的。iPad 要求第一次朗读发生在点按里 */
export function speakAll(parts: readonly Said[], slow = false): void {
  if (!speechSupported()) return;
  speechSynthesis.cancel();
  for (const part of parts) speechSynthesis.speak(utter(part, slow));
}

/** 读一段中文，里面的英语换英语的声音 */
export const speak = (text: string): void => speakAll(splitSpeech(text));

/** 这一段该用哪种声音：有汉字的用中文，别的当英语 */
export const said = (text: string): Said => (/[\u4e00-\u9fff]/.test(text) ? { text } : { text, english: true });
/** 读题目里要听的一段 */
export const sayText = (text: string, slow = false): void => speakAll([said(text)], slow);

/** 读一个英语单词或一句英语 */
export const sayEnglish = (text: string, slow = false): void => speakAll([{ text, english: true }], slow);

export const stopSpeaking = (): void => {
  if (speechSupported()) speechSynthesis.cancel();
};
