// 题图是整段 SVG，直接放进页面里显示，所以只留画图用得着的标签和属性
const TAGS = ['svg', 'g', 'path', 'line', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'text'];
const ATTRIBUTES = [
  'viewBox', 'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points', 'transform',
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-opacity', 'font-size', 'font-weight', 'text-anchor',
];
const VALUE = /^[\w\s.,()#%-]*$/;

/** 不能直接放进页面时说明原因 */
export function figureProblem(svg) {
  if (!/^<svg viewBox="[-\d. ]+">.*<\/svg>$/s.test(svg)) return '不是一整段 SVG';
  // 去掉认得的标签以后，不能再有尖括号
  const rest = svg.replace(/<\/?([a-zA-Z]+)((?:\s+[\w-]+="[^"<>]*")*)\s*\/?>/g, (all, tag, attributes) => {
    const good = TAGS.includes(tag) && [...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].every(([, name, value]) => ATTRIBUTES.includes(name) && VALUE.test(value));
    return good ? '' : all;
  });
  return /[<>]/.test(rest) ? `有不认得的内容：${/<[^>]*>?/.exec(rest)?.[0].slice(0, 60)}` : null;
}

/** 原图的填色是很淡的灰（0.04 到 0.45），放在卡片上看不清。整体加深，原来谁深谁浅不变；颜色在样式里换成主色 */
const deepen = (opacity) => String(Math.round(Math.min(0.9, opacity * 2.2 + 0.04) * 100) / 100);

/** 下面写着颜色的球，照写的涂，不能一律用主色 */
const NAMED = { 红: '#e5483b', 黄: '#ffd02e', 蓝: '#3a4bd8', 绿: '#35a35a', 白: '#fff', 黑: '#181d42' };
const paintNamed = (svg) =>
  svg.split(/(?<=<\/text>)/).map((part) => {
    const color = NAMED[/>([^<]+)<\/text>$/.exec(part)?.[1]];
    return color ? part.replace(/fill="currentColor" fill-opacity="[^"]*"/g, `fill="${color}"`) : part;
  }).join('');

export function cleanFigure(svg) {
  const cleaned = paintNamed(svg).replace(/\s(?:xmlns|font-family)="[^"]*"/g, '')
    // 坐标留 1 位小数就够；图里写的字不能动
    .replace(/<[^>]*>/g, (tag) => tag.replace(/([\w-]+)="([^"]*)"/g, (all, name, value) => {
      if (name === 'fill-opacity') return `${name}="${deepen(Number(value))}"`;
      return name === 'stroke-opacity' ? all : `${name}="${value.replace(/(\d+\.\d)\d+/g, '$1')}"`;
    })).trim();
  const problem = figureProblem(cleaned);
  if (problem) throw new Error(problem);
  return cleaned;
}
