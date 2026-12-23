import type { GraphNode } from '@kg/core';
import { describe, expect, it } from 'vitest';
import { byUnit } from '../src/features/common/units.ts';
import { describeWrong, splitWrong } from '../src/usecases/family/quiz.ts';

describe('错题分行显示', () => {
  const wrong = { value: '{2/5}', correct: false };
  const question = { prompt: '计算：\n{1/2} + {1/3} =（　）', options: [wrong, { value: '{5/6}', correct: true }] };

  it('做题记下的错题，拆得出题目、我的答案和正确答案', () => {
    for (const fill of [undefined, { keys: 'number' }]) {
      const { text } = describeWrong({ ...question, ...(fill && { fill }) } as unknown as Parameters<typeof describeWrong>[0], wrong as Parameters<typeof describeWrong>[1]);
      expect(splitWrong(text)).toEqual({ question: '计算：，1/2 + 1/3 =（　）', mine: '2/5', answer: '5/6' });
    }
  });

  it('家长自己写的没有固定写法，原样显示', () => {
    expect(splitWrong('13 − 5 写成了 9')).toBeNull();
    expect(splitWrong('')).toBeNull();
  });
});

describe('按单元分开', () => {
  const node = (id: string, unit?: string) => ({ id, book: { grade: 5, term: 1, ...(unit && { unit }) } }) as unknown as GraphNode;

  it('按第几单元排，综合与实践在后面，没写单元的在最后；单元里先后不变', () => {
    const nodes = [node('a'), node('b', '第10单元 总复习'), node('c', '综合与实践 密铺'), node('d', '第2单元 小数乘法'), node('e', '第2单元 小数乘法'), node('f', '第1单元 组合体')];
    expect(byUnit(nodes).map(([unit, list]) => [unit, list.map(({ id }) => id).join('')])).toEqual([
      ['第1单元 组合体', 'f'],
      ['第2单元 小数乘法', 'de'],
      ['第10单元 总复习', 'b'],
      ['综合与实践 密铺', 'c'],
      ['', 'a'],
    ]);
  });
});
