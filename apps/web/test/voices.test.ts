import { expect, it } from 'vitest';
import { clipOf, openPack } from '../src/usecases/voices.ts';

/** 照 scripts/voices/make.py 的格式拼一个 */
function pack(clips: Record<string, string>): ArrayBuffer {
  const encode = (text: string) => new TextEncoder().encode(text);
  const index: Record<string, [number, number]> = {};
  let at = 0;
  for (const [text, sound] of Object.entries(clips)) {
    index[text] = [at, encode(sound).length];
    at += encode(sound).length;
  }
  const head = encode(JSON.stringify(index));
  const bytes = new Uint8Array(4 + head.length + at);
  new DataView(bytes.buffer).setUint32(0, head.length, true);
  bytes.set(head, 4);
  bytes.set(encode(Object.values(clips).join('')), 4 + head.length);
  return bytes.buffer;
}

it('每句话取到自己的那一段', async () => {
  const opened = openPack(pack({ '水果': '一段', "What's this?": 'second', '桂花': '三' }));
  expect(await clipOf(opened, '水果')?.text()).toBe('一段');
  expect(await clipOf(opened, ' What’s this? ')?.text()).toBe('second');
  expect(await clipOf(opened, '桂花')?.text()).toBe('三');
});

it('没合成过的、还没下载的，都给空，改用设备的声音', () => {
  const opened = openPack(pack({ '水果': '一段' }));
  expect([clipOf(opened, '蔬菜'), clipOf(undefined, '水果')]).toEqual([null, null]);
});
