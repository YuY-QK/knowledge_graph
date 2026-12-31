import { findClip } from './voices.ts';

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

const speakDevice = (parts: readonly Said[], slow: boolean): void => parts.forEach((part) => speechSynthesis.speak(utter(part, slow)));

/** 放合成好的声音，一直用同一个：iPad 上点按时放过一次，以后不点也能放 */
let player: HTMLAudioElement | undefined;
/** 正在放的这一段，换下一段时释放 */
let playing = '';
/** 第几次读。停下或者读别的以后，前一次的就不再往下放 */
let turn = 0;

function play(parts: readonly Said[], clips: readonly Blob[], slow: boolean): void {
  const audio = (player ??= new Audio());
  const mine = turn;
  const next = (at: number): void => {
    const clip = clips[at];
    if (mine !== turn || !clip) return;
    URL.revokeObjectURL(playing);
    playing = URL.createObjectURL(clip);
    audio.dataset['text'] = parts[at]!.text;
    audio.src = playing;
    // 换一段会变回默认的速度，所以两个都要写
    audio.defaultPlaybackRate = audio.playbackRate = slow ? 0.7 : 1;
    audio.onended = () => next(at + 1);
    // 放不出来，剩下的用设备的声音读
    audio.play().catch(() => mine === turn && speakDevice(parts.slice(at), slow));
  };
  next(0);
}

/** 半个样本都没有的 WAV，听不见 */
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQIAAAAAAA==';
/** iPad 只让点按时放声音。第一次点页面时先放一下没有声音的，以后换到下一题就能自动读 */
export function unlockOnTap(): void {
  document.addEventListener(
    'click',
    () => {
      player ??= new Audio();
      player.src = SILENCE;
      player.play().catch(() => {});
    },
    { once: true, capture: true },
  );
}

/** 一段接一段地读，先停下正在读的。全都合成过就放合成的，不然整段用设备的声音，免得一会儿一个声音。iPad 要求第一次朗读发生在点按里 */
export function speakAll(parts: readonly Said[], slow = false): void {
  if (!speechSupported()) return;
  stopSpeaking();
  const clips = parts.flatMap(({ text, english }) => findClip(text, english === true) ?? []);
  if (parts.length > 0 && clips.length === parts.length) play(parts, clips, slow);
  else speakDevice(parts, slow);
}

/** 读一段中文，里面的英语换英语的声音 */
export const speak = (text: string): void => speakAll(splitSpeech(text));

/** 这一段该用哪种声音：有汉字的用中文，别的当英语 */
export const said = (text: string): Said => (/[\u4e00-\u9fff]/.test(text) ? { text } : { text, english: true });
/** 读题目里要听的一段 */
export const sayText = (text: string, slow = false): void => speakAll([said(text)], slow);
/** 一句接一句地读，比如一首诗 */
export const sayLines = (lines: readonly string[], slow = false): void => speakAll(lines.map(said), slow);

/** 读一个英语单词或一句英语 */
export const sayEnglish = (text: string, slow = false): void => speakAll([{ text, english: true }], slow);

export const stopSpeaking = (): void => {
  turn++;
  player?.pause();
  if (speechSupported()) speechSynthesis.cancel();
};
