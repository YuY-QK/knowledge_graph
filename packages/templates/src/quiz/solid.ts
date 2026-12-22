import { choices, near, wrong, type Wrong } from '../options.ts';
import { list, options, range } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

/** 长、宽、高；正方体三个一样 */
type Size = [number, number, number];

const CUBE = { name: '正方体', describe: ([a]: Size) => `棱长是 ${a} 厘米` };
const CUBOID = { name: '长方体', describe: ([a, b, c]: Size) => `长是 ${a} 厘米，宽是 ${b} 厘米，高是 ${c} 厘米` };

interface Ask {
  label: string;
  unit: string;
  what: string;
  answer(size: Size): number;
  wrongs(size: Size, cube: boolean): (Wrong | false)[];
}

const volume = ([a, b, c]: Size) => a * b * c;
/** 相邻三个面的面积和 */
const faces = ([a, b, c]: Size) => a * b + a * c + b * c;
const sum = ([a, b, c]: Size) => a + b + c;

// 加一种问法在这里加一项
const ASKS: Record<string, Ask> = {
  volume: {
    label: '求体积', unit: '立方厘米', what: '体积是', answer: volume,
    wrongs: (size, cube) => [
      wrong(2 * faces(size), 'mixed-up', '这是表面积。体积 = 长 × 宽 × 高'),
      cube && wrong(3 * size[0], 'times-three', '棱长的立方是三个棱长相乘，不是乘 3'),
      wrong(size[0] * size[1], 'missed-part', '还要再乘高'),
    ],
  },
  surface: {
    label: '求表面积', unit: '平方厘米', what: '表面积是', answer: (size) => 2 * faces(size),
    wrongs: (size, cube) => [
      wrong(volume(size), 'mixed-up', '这是体积。表面积是 6 个面的面积加起来'),
      wrong(faces(size), 'missed-part', '一共有 6 个面，相对的两个面一样大'),
      cube && wrong(4 * size[0] ** 2, 'missed-part', '正方体有 6 个面，不是 4 个'),
    ],
  },
  edges: {
    label: '求棱长总和', unit: '厘米', what: '所有的棱加起来长', answer: (size) => 4 * sum(size),
    wrongs: (size) => [
      wrong(sum(size), 'missed-part', '长、宽、高各有 4 条，一共 12 条棱'),
      wrong(2 * sum(size), 'missed-part', '长、宽、高各有 4 条，不是 2 条'),
      wrong(volume(size), 'mixed-up', '这是体积。棱长总和是把 12 条棱加起来'),
    ],
  },
};

export const solid: QuizTemplate = {
  id: 'solid',
  name: '长方体和正方体',
  description: '求体积、表面积、棱长总和，或由体积求高',
  params: [
    { key: 'shapes', label: '哪些图形', kind: 'multi', options: options(['cuboid', '长方体'], ['cube', '正方体']), default: ['cuboid', 'cube'] },
    { key: 'ask', label: '问什么', kind: 'multi', options: [...Object.entries(ASKS).map(([value, a]) => ({ value, label: a.label })), { value: 'height', label: '知道体积，求高（长方体）' }], default: ['volume', 'surface'] },
    { key: 'size', label: '每条边（厘米）', kind: 'range', min: 1, max: 30, default: [2, 10] },
  ],
  mistakes: [
    { id: 'mixed-up', label: '体积和表面积弄混' },
    { id: 'missed-part', label: '漏算了一部分' },
    { id: 'times-three', label: '立方算成了乘 3' },
  ],
  check: (params) => (pairs(params).length ? null : '由体积求高只能用长方体，请把“长方体”也选上'),
  generate(params, random) {
    const { shape, ask } = pick(random, pairs(params));
    const edge = () => int(random, ...range(params, 'size'));
    const [x, y, z] = [edge(), edge(), edge()];
    const size: Size = shape === 'cube' ? [x, x, x] : [Math.max(x, y), Math.min(x, y), z];
    if (ask === 'height') {
      const [a, b, c] = size;
      return choices(random, {
        prompt: `长方体的体积是 ${volume(size)} 立方厘米，长是 ${a} 厘米，宽是 ${b} 厘米，高是（ ）厘米`,
        answer: c,
        wrongs: [wrong(b * c, 'missed-part', '除以长以后，还要再除以宽'), wrong(a * c, 'missed-part', '除以宽以后，还要再除以长')],
        ...near(random, c, 1),
      });
    }
    const it = ASKS[ask]!;
    const kind = shape === 'cube' ? CUBE : CUBOID;
    const answer = it.answer(size);
    return choices(random, {
      prompt: `${kind.name}的${kind.describe(size)}，${it.what}（ ）${it.unit}`,
      visual: { type: 'solid-shape', length: size[0], width: size[1], height: size[2] },
      answer,
      wrongs: it.wrongs(size, shape === 'cube'),
      ...near(random, answer, 1),
    });
  },
};

/** 能搭配起来的图形和问法 */
const pairs = (params: Params) =>
  list(params, 'shapes').flatMap((shape) => list(params, 'ask').flatMap((ask) => (ask === 'height' && shape === 'cube' ? [] : [{ shape, ask }])));
