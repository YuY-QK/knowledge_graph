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

/** 搞怪或机械的声音，不用。iPad 按名字排，Eddy 这一组总在最前面 */
const ROBOTIC =
  /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Eddy|Flo|Fred|Good News|Grandma|Grandpa|Jester|Junior|Kathy|Organ|Ralph|Reed|Rocko|Sandy|Shelley|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
/** 设备上另外下载的高音质声音，名字后面有标记 */
const BETTER = /premium|enhanced|高音质|优化音质|高质量|增强/i;

/** 先用这几个声音，排在前面的更好听 */
const NAMES = {
  'zh-CN': ['Yue', '月', 'Tingting', 'Ting-Ting', '婷婷', 'Microsoft Xiaoxiao', 'Microsoft Yaoyao', 'Microsoft Huihui'],
  'en-US': ['Ava', 'Samantha', 'Allison', 'Google US English', 'Microsoft Aria', 'Microsoft Jenny', 'Microsoft Zira'],
  'en-GB': ['Serena', 'Kate', 'Daniel', 'Google UK English Female', 'Microsoft Sonia', 'Microsoft Libby', 'Microsoft Hazel'],
} as const;
type Lang = keyof typeof NAMES;
const ACCENTS: Record<Accent, Lang> = { us: 'en-US', gb: 'en-GB' };

type Candidate = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI' | 'localService'>;

/** 挑一个最自然的：先看是不是设备自带，再看是不是高音质，最后看名字。只有机械的声音时不指定，由设备自己选 */
export function pickVoice<T extends Candidate>(voices: readonly T[], lang: Lang): T | undefined {
  const score = ({ name, voiceURI, localService }: T) => {
    const at = NAMES[lang].findIndex((one) => name.startsWith(one));
    return (localService ? 1000 : 0) + (BETTER.test(name) || BETTER.test(voiceURI) ? 100 : 0) + (at < 0 ? 0 : 50 - at);
  };
  return voices
    .filter((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase())
    .filter((v) => !ROBOTIC.test(v.name) && !/eloquence/i.test(v.voiceURI))
    .reduce<T | undefined>((best, v) => (best && score(best) >= score(v) ? best : v), undefined);
}

/** 这台设备能不能读英语。声音列表可能还没到，这时先当作能读 */
export function canHearEnglish(): boolean {
  if (!speechSupported()) return false;
  const voices = speechSynthesis.getVoices();
  return voices.length === 0 || voices.some(({ lang }) => /^en/i.test(lang));
}

function utter({ text, english }: Said, slow: boolean): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(english ? text.replace(/’/g, "'") : speakable(text));
  const lang = english ? ACCENTS[accent] : 'zh-CN';
  utterance.lang = lang;
  utterance.rate = english ? (slow ? 0.55 : 0.85) : slow ? 0.6 : 0.9;
  const voice = pickVoice(speechSynthesis.getVoices(), lang);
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
