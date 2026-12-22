export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

export const lcm = (a: number, b: number): number => (a / gcd(a, b)) * b;

/** 照原样写的分数，不约分；分子可以是 '?' */
export const raw = (n: number | '?', d: number): string => `{${n}/${d}}`;

/** 约成最简；分母约成 1 时写成整数 */
export function reduced(n: number, d: number): string {
  const g = gcd(n, d) || 1;
  return d / g === 1 ? String(n / g) : raw(n / g, d / g);
}

/** 选项的值：整数、小数和分数按大小比较（2/4、0.5、0.50 相同），其他文字按原文比较 */
export function valueKey(text: string): string {
  const value = text.trim();
  const fraction = /^\{(\d+)\/(\d+)\}$/.exec(value);
  const number = /^(-?\d+)(?:\.(\d+))?$/.exec(value);
  const [n, d] = fraction
    ? [Number(fraction[1]), Number(fraction[2])]
    : number
      ? [Number(number[1] + (number[2] ?? '')), 10 ** (number[2]?.length ?? 0)]
      : [0, 0];
  if (!d) return value;
  const g = gcd(n, d) || 1;
  return `${n / g}/${d / g}`;
}
