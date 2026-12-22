import type { Question, Random } from '@kg/core';
import { choices, wrong } from '../options.ts';
import { list, num } from '../params.ts';
import { int, pick } from '../random.ts';
import type { Params, QuizTemplate } from '../types.ts';

type Write = (column: number, row: number) => string;
const pair: Write = (column, row) => `(${column}, ${row})`;
const words: Write = (column, row) => `第 ${column} 列第 ${row} 行`;

const ask = (label: string, answer: Write, prompt: Write, picture: boolean) => ({
  label,
  make(params: Params, random: Random): Question {
    const [columns, rows] = [num(params, 'columns'), num(params, 'rows')];
    const column = int(random, 1, columns);
    // 列和行不同，才看得出有没有写反
    const row = pick(random, Array.from({ length: rows }, (_, i) => i + 1).filter((r) => r !== column));
    return choices(random, {
      prompt: prompt(column, row),
      ...(picture && { visual: { type: 'grid', columns, rows, column, row } }),
      answer: answer(column, row),
      wrongs: [wrong(answer(row, column), 'swapped', '数对里先写第几列，再写第几行')],
      fill: () => answer(int(random, 1, columns), int(random, 1, rows)),
      spare: (i) => answer(1 + (i % columns), 1 + (Math.floor(i / columns) % rows)),
    });
  },
});

// 加一种问法在这里加一项
const ASKS = {
  picture: ask('看图写数对', pair, () => '图上的圆点用数对表示是（ ）', true),
  write: ask('第几列第几行写成数对', pair, (c, r) => `${words(c, r)}，用数对表示是（ ）`, false),
  read: ask('数对表示第几列第几行', words, (c, r) => `数对 ${pair(c, r)} 表示（ ）`, false),
};

export const position: QuizTemplate = {
  id: 'position',
  name: '用数对表示位置',
  description: '第几列第几行和数对的互相转换',
  params: [
    { key: 'ask', label: '问什么', kind: 'multi', options: Object.entries(ASKS).map(([value, a]) => ({ value, label: a.label })), default: Object.keys(ASKS) },
    { key: 'columns', label: '一共几列', kind: 'number', min: 3, max: 8, default: 6 },
    { key: 'rows', label: '一共几行', kind: 'number', min: 3, max: 6, default: 5 },
  ],
  mistakes: [{ id: 'swapped', label: '列和行写反' }],
  generate: (params, random) => ASKS[pick(random, list(params, 'ask')) as keyof typeof ASKS].make(params, random),
};
