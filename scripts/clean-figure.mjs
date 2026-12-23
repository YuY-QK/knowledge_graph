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

export function cleanFigure(svg) {
  const cleaned = svg.replace(/\s(?:xmlns|font-family)="[^"]*"/g, '')
    // 坐标留 1 位小数就够；图里写的字不能动
    .replace(/<[^>]*>/g, (tag) => tag.replace(/(\d+\.\d)\d+/g, '$1')).trim();
  const problem = figureProblem(cleaned);
  if (problem) throw new Error(problem);
  return cleaned;
}
