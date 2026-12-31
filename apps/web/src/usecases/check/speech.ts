import { pickVoice } from '../speech.ts';

export interface Voice {
  name: string;
  lang: string;
  /** 设备自带，不用联网 */
  local: boolean;
}

export const speechSupported = () => 'speechSynthesis' in window;

const chinese = () => speechSynthesis.getVoices().filter((voice) => /^(zh|cmn|yue)/i.test(voice.lang));

/** 声音列表可能晚到：先读一次，变化时和过一会儿再读 */
export function watchVoices(listener: (voices: Voice[]) => void): () => void {
  if (!speechSupported()) return () => {};
  const read = () => listener(chinese().map((v) => ({ name: v.name, lang: v.lang, local: v.localService })));
  read();
  speechSynthesis.addEventListener('voiceschanged', read);
  const timers = [500, 2000, 5000].map((delay) => setTimeout(read, delay));
  return () => {
    speechSynthesis.removeEventListener('voiceschanged', read);
    timers.forEach(clearTimeout);
  };
}

/** 要在点按事件里直接调用，中间不能有等待 */
export function speak(text: string): void {
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  const voice = pickVoice(speechSynthesis.getVoices(), 'zh-CN');
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
}
