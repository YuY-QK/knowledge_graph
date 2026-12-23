// 把一页互动页面和它用到的公共文件拼成一份能单独显示的网页

/** 接在页面自己的样式后面 */
const STYLE = `
/* 收紧标题和空白，一打开就看得到能动手的地方；册别标签藏起来，和孩子手里的课本可能对不上 */
.lesson-hero{padding:12px 0 14px;gap:10px}
.lesson-hero h1{font-size:clamp(1.4rem,3vw,1.8rem)}
.lesson-lead{margin-top:8px;max-width:none;line-height:1.6}
.lesson-section{padding:22px 0 30px}
.section-heading{margin-bottom:14px}
.section-heading h2{font-size:clamp(1.3rem,2.6vw,1.6rem)}
.lesson-kicker,.lesson-stamp,.lesson-footer span+span{display:none}
body{padding-bottom:28px}
/* 有几页的图在竖屏和手机上会撑出去 */
@media(min-width:701px) and (max-width:900px){.lab-grid{grid-template-columns:230px minmax(0,1fr)}}
.clock-stage,.percent-grid,.fraction-area{max-width:100%}
.clock-stage{grid-template-columns:minmax(0,1fr) minmax(0,.58fr)}
.fraction-model,.decimal-model{grid-template-columns:minmax(0,1fr)}
@media(max-width:700px){.digit-ribbon>*{flex-shrink:1;min-width:0}.array-board{grid-template-columns:minmax(0,max-content)}.array-row{gap:4px}.math-dot{flex:0 1 20px;min-width:0;height:auto;aspect-ratio:1}}
/* 底 6、高 4 的平行四边形，原来画得又窄又高 */
.polygon-stage{width:100%;justify-items:center}
.polygon-shape{width:min(285px,100%);min-height:0;aspect-ratio:15/8}
`;
/** 只许用拼进来的内容，不许连网 */
const POLICY = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">`;

/** asset 按文件名给出公共文件的内容，没有就抛错 */
export function assembleLab(page: string, asset: (name: string) => string): string {
  const css = (name: string): string => asset(name).replace(/@import url\("\.\/([\w.-]+)"\);/g, (_, other: string) => css(other));
  return page
    .replace(/<script src="侧边目录\.js"><\/script>/, '')
    .replace(/<a class="back-link"[^>]*>.*?<\/a>/, '')
    .replace(/<link rel="stylesheet" href="\.\.\/assets\/([\w.-]+)"\s*\/?>/g, (_, name: string) => `<style>${css(name)}</style>`)
    .replace(/<script src="\.\.\/assets\/([\w.-]+)"><\/script>/g, (_, name: string) => `<script>${asset(name)}</script>`)
    .replace('<head>', () => `<head>${POLICY}`)
    .replace('</head>', () => `<style>${STYLE}</style></head>`);
}
