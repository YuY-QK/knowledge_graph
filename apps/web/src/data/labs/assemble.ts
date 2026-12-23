// 从一页互动页面里取出一个操作台，和它用到的公共文件拼成一份能单独显示的网页

/** 接在页面自己的样式后面 */
const STYLE = `
/* 只留操作台：学、练、讲都在应用的卡片上，这里的标题、小测、得分和总结不再重复一遍 */
.lesson-hero,.lesson-footer,[data-quiz],.section-number,.section-heading h2{display:none!important}
.lesson-section{padding:14px 0 20px;border:0}
.reveal{opacity:1!important;transform:none!important;transition:none!important}
.section-heading{display:block;margin-bottom:12px}
.section-heading p{max-width:none;margin:0}
body{padding-bottom:16px}
/* 公共样式把圆的东西都盖成了方的，还原 */
.lab-stage :is(.count-object,.coin,.angle-handle,.remainder-token,.weight-chip,.size-handle,.degree-mark,.spinner,.unit-weight,.line-point,.place-point,.ratio-unit,.circle-model,.radius-choice,.rolling-circle,.graph-point),.quarter-clock button,.draw-ray button{border-radius:50%!important}
/* 三年级那套黄色里，深底按钮上的字看不清 */
body[data-grade="g3"] .lab-controls :is(.active,.control-action){color:#fbeecb!important}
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

/**
 * part 是要留下哪个操作台，对应页面里 aria-labelledby 的开头。asset 按文件名给出公共文件的内容，没有就抛错。
 * 别的部分只藏起来，不删：页面自己的脚本要找得到它们。
 */
export function assembleLab(page: string, part: string, asset: (name: string) => string): string {
  if (!page.includes(`aria-labelledby="${part}-title"`)) throw new Error(`没有操作台 ${part}`);
  const only = `.lesson-section:not([aria-labelledby="${part}-title"]){display:none!important}`;
  const css = (name: string): string => asset(name).replace(/@import url\("\.\/([\w.-]+)"\);/g, (_, other: string) => css(other));
  return page
    .replace(/<script src="侧边目录\.js"><\/script>/, '')
    .replace(/<a class="back-link"[^>]*>.*?<\/a>/, '')
    .replace(/<link rel="stylesheet" href="\.\.\/assets\/([\w.-]+)"\s*\/?>/g, (_, name: string) => `<style>${css(name)}</style>`)
    .replace(/<script src="\.\.\/assets\/([\w.-]+)"><\/script>/g, (_, name: string) => `<script>${asset(name)}</script>`)
    .replace('<head>', () => `<head>${POLICY}`)
    .replace('</head>', () => `<style>${STYLE}${only}</style></head>`);
}
