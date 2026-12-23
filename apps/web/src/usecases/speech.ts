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
    .replace(/\n/g, '。');

/** 用设备自带的声音读。iPad 要求第一次朗读发生在点按里 */
export function speak(text: string): void {
  if (!speechSupported()) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(speakable(text));
  utterance.lang = 'zh-CN';
  utterance.rate = 0.9;
  const voice = speechSynthesis.getVoices().find((v) => v.localService && /zh[-_]CN/i.test(v.lang));
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
}

export const stopSpeaking = (): void => {
  if (speechSupported()) speechSynthesis.cancel();
};
