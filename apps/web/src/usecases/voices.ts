// 自带内容用事先合成好的声音读，比设备自带的自然。怎么合成见 scripts/voices/README.md
import { dropOldPacks, readPack } from '../data/voices.ts';
import list from './voices.json' with { type: 'json' };

/** 女声还是男声 */
export type Sex = 'f' | 'm';
/** 中文；英语的美音、英音 */
export type VoiceLang = 'zh' | 'us' | 'gb';
/** 一个声音包：每句话在文件的哪一段 */
export interface Pack {
  bytes: ArrayBuffer;
  start: number;
  index: Map<string, readonly [from: number, length: number]>;
}

/** 文件开头 4 个字节写目录有多长，然后是目录，然后一条接一条的 MP3 */
export function openPack(bytes: ArrayBuffer): Pack {
  const length = new DataView(bytes).getUint32(0, true);
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length))) as Record<string, [number, number]>;
  return { bytes, start: 4 + length, index: new Map(Object.entries(index)) };
}

/** 和 scripts/voice-texts.mjs 里的一样 */
const voiceKey = (text: string): string => text.trim().replace(/’/g, "'");

export function clipOf(pack: Pack | undefined, text: string): Blob | null {
  const place = pack?.index.get(voiceKey(text));
  return pack && place ? new Blob([new Uint8Array(pack.bytes, pack.start + place[0], place[1])], { type: 'audio/mpeg' }) : null;
}

const files: Partial<Record<string, { file: string; size: number }>> = list;
const packs = new Map<string, Pack>();
let wanted: string[] = [];
let failed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** 下载好了没有。没下好、没下完的时候，用设备自带的声音读 */
export const voiceState = (): 'ready' | 'loading' | 'failed' => (wanted.every((name) => packs.has(name)) ? 'ready' : failed ? 'failed' : 'loading');
export function watchVoiceState(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

async function load(): Promise<void> {
  const names = wanted;
  failed = false;
  tell();
  const results = await Promise.allSettled(names.filter((name) => !packs.has(name)).map(async (name) => packs.set(name, openPack(await readPack(files[name]!)))));
  // 下载的时候又换了声音，由后一次来管
  if (names !== wanted) return;
  failed = results.some(({ status }) => status === 'rejected');
  // 内存里只留正在用的
  if (!failed) for (const name of packs.keys()) if (!names.includes(name)) packs.delete(name);
  tell();
  if (!failed) await dropOldPacks(Object.values(files).map((one) => one!.file)).catch(() => {});
}

/** 换成这个声音，没下载过的先下载 */
export function chooseVoices(sex: Sex, accent: 'us' | 'gb'): Promise<void> {
  wanted = [`zh-${sex}`, `${accent}-${sex}`];
  return load();
}
/** 上次没下好的，再试一次 */
export const retryVoices = (): Promise<void> => (voiceState() === 'failed' ? load() : Promise.resolve());

/** 这句话合成过就给出来。english 是用英语的声音 */
export function findClip(text: string, english: boolean): Blob | null {
  const name = wanted[english ? 1 : 0];
  return name === undefined ? null : clipOf(packs.get(name), text);
}
