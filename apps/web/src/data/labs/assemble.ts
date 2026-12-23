// 从一页互动页面里取出一个操作台，和它用到的公共文件拼成一份能单独显示的网页
import { PATCHES, STYLE } from './looks.ts';

/** 只许用拼进来的内容，不许连网 */
const POLICY = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">`;

/**
 * part 是要留下哪个操作台，对应页面里 aria-labelledby 的开头。asset 按文件名给出公共文件的内容，没有就抛错。
 * 别的部分只藏起来，不删：页面自己的脚本要找得到它们。
 */
export function assembleLab(page: string, part: string, asset: (name: string) => string): string {
  if (!page.includes(`aria-labelledby="${part}-title"`)) throw new Error(`没有操作台 ${part}`);
  const only = `.lesson-section:not([aria-labelledby="${part}-title"]){display:none!important}`;
  const css = (name: string): string => asset(name).replace(/@import url\("\.\/([\w.-]+)"\);/g, (_, other: string) => css(other));
  return PATCHES.reduce((text, [from, to]) => text.replace(from, () => to), page)
    .replace(/<script src="侧边目录\.js"><\/script>/, '')
    .replace(/<a class="back-link"[^>]*>.*?<\/a>/, '')
    .replace(/<link rel="stylesheet" href="\.\.\/assets\/([\w.-]+)"\s*\/?>/g, (_, name: string) => `<style>${css(name)}</style>`)
    .replace(/<script src="\.\.\/assets\/([\w.-]+)"><\/script>/g, (_, name: string) => `<script>${asset(name)}</script>`)
    .replace('<head>', () => `<head>${POLICY}`)
    .replace('</head>', () => `<style>${STYLE}${only}</style></head>`);
}
