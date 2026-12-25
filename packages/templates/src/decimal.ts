// 小数一律记成“整数 + 小数位数”，比如 3.7 是 (37, 1)，避免 0.1 + 0.2 这样的误差

/** 保留末尾的 0：(170, 2) 写成 1.70 */
export function fixed(n: number, places: number): string {
  if (places <= 0) return String(n * 10 ** -places);
  const digits = String(n).padStart(places + 1, '0');
  return `${digits.slice(0, -places)}.${digits.slice(-places)}`;
}

/** 去掉末尾的 0：(170, 2) 写成 1.7；位数是负数时往大了乘 */
export const decimal = (n: number, places: number): string => {
  const text = fixed(n, places);
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
};

/** n ÷ d 四舍五入到整数 */
export const roundDiv = (n: number, d: number): number => Math.floor((2 * n + d) / (2 * d));
