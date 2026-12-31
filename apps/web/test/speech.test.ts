import { expect, it } from 'vitest';
import { pickVoice, speakable, splitSpeech } from '../src/usecases/speech.ts';

it.each([
  ['9 − 5 = （ ）', '9 减 5 等于 几'],
  ['−3 + 5 = ？', '负3 加 5 等于 ？'],
  ['8 + (−4) = ？', '8 加 (负4) 等于 ？'],
  ['5 − (−3)', '5 减 (负3)'],
  ['正确答案是 −{1/2}', '正确答案是 负2分之1'],
  ['(3) − 5', '(3) 减 5'],
])('%s 读作“%s”', (text, spoken) => expect(speakable(text)).toBe(spoken));

it.each([
  ['“clever”是什么意思？', ['clever']],
  ["用 What's he like? 问别人是什么样的人", ["What's he like?"]],
  ['cm 和 kg 都是单位，pH 是 7', []],
  ['Tom is tall. He can play chess.', ['Tom is tall. He can play chess.']],
])('%s 里用英语的声音读的', (text, english) => {
  const parts = splitSpeech(text);
  expect(parts.filter((part) => part.english).map((part) => part.text)).toEqual(english);
  // 一个字都不丢
  expect(parts.map((part) => part.text).join('').replace(/[^\p{L}\p{N}]/gu, '')).toBe(text.replace(/[^\p{L}\p{N}]/gu, ''));
});

const voice = (name: string, lang = 'zh-CN', voiceURI = name, localService = true) => ({ name, lang, voiceURI, localService });

it.each([
  ['iPad 上排在最前面的机械声音不用', [voice('Eddy (中文（中国大陆）)'), voice('Flo'), voice('婷婷')], '婷婷'],
  ['换了名字也认得出机械的声音', [voice('埃迪', 'zh-CN', 'com.apple.eloquence.zh-CN.Eddy'), voice('Tingting')], 'Tingting'],
  ['下载了高音质的就用它', [voice('Tingting'), voice('Lili (Premium)')], 'Lili (Premium)'],
  ['先用设备自带的，不连网', [voice('Google 普通话', 'zh-CN', 'google', false), voice('Microsoft Huihui')], 'Microsoft Huihui'],
  ['只有联网的也能用', [voice('Google 普通话', 'zh-CN', 'google', false)], 'Google 普通话'],
  ['别的地方的中文不算', [voice('Meijia', 'zh-TW'), voice('Tingting', 'zh_CN')], 'Tingting'],
  ['只有机械的声音，由设备自己选', [voice('Eddy'), voice('Rocko')], undefined],
])('挑声音：%s', (_, voices, name) => expect(pickVoice(voices, 'zh-CN')?.name).toBe(name));

it('英音和美音各挑各的', () => {
  const voices = [voice('Fred', 'en-US'), voice('Samantha', 'en-US'), voice('Daniel', 'en-GB'), voice('Kate', 'en-GB')];
  expect([pickVoice(voices, 'en-US')?.name, pickVoice(voices, 'en-GB')?.name]).toEqual(['Samantha', 'Kate']);
});
