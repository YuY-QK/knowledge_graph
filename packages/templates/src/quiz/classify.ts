import { list, range } from '../params.ts';
import { pick } from '../random.ts';
import type { QuizTemplate } from '../types.ts';
import { chanceConcepts } from './concepts/chance.ts';
import { fractionConcepts, properFractions } from './concepts/fractions.ts';
import { recurringConcepts } from './concepts/recurring.ts';
import { shapeConcepts } from './concepts/shapes.ts';
import type { Concept } from './concepts/types.ts';

// 加一个概念在 concepts 里加一项，参数里的选项自动跟着变
const CONCEPTS: Record<string, Concept> = { ...fractionConcepts, ...shapeConcepts, ...chanceConcepts, ...recurringConcepts };

export const classify: QuizTemplate = {
  id: 'classify',
  name: '概念辨析',
  description: '分数的概念、认识图形、可能性大小、循环小数',
  params: [
    { key: 'concepts', label: '考哪些概念', kind: 'multi', options: Object.entries(CONCEPTS).map(([value, c]) => ({ value, label: c.label })), default: ['proper', 'improper'] },
    { key: 'denominator', label: '分母范围（分数的概念用）', kind: 'range', min: 2, max: 20, default: [2, 9] },
    { key: 'parts', label: '平均分成几份（整体的几分之几时用）', kind: 'range', min: 2, max: 10, default: [2, 5] },
    { key: 'each', label: '每份几个（整体的几分之几时用）', kind: 'range', min: 2, max: 10, default: [2, 4] },
  ],
  mistakes: [
    { id: 'mixed-up-proper', label: '真分数和假分数弄混' },
    { id: 'used-numerator', label: '按分子写分数单位' },
    { id: 'unit-not-fraction', label: '分数单位写成整数' },
    { id: 'used-denominator', label: '按分母数分数单位的个数' },
    { id: 'wrong-whole', label: '弄错了单位“1”' },
    { id: 'gave-count', label: '答了个数而不是几分之几' },
    { id: 'wrong-shape', label: '图形认错' },
    { id: 'solid-not-flat', label: '平面图形和立体图形弄混' },
    { id: 'counted-all', label: '把别的图形也数进去了' },
    { id: 'not-compared', label: '没有比较个数的多少' },
    { id: 'not-in-box', label: '没看清盒子里有什么' },
    { id: 'finite', label: '把有限小数当成循环小数' },
    { id: 'no-cycle', label: '把不循环的无限小数当成循环小数' },
    { id: 'cycle-too-long', label: '循环节多写了' },
    { id: 'cycle-too-short', label: '循环节少写了' },
    { id: 'cycle-start', label: '循环节的开头找错' },
  ],
  check(params) {
    const [low, high] = range(params, 'denominator');
    if (list(params, 'concepts').includes('improper') && properFractions(low, high).length < 3) {
      return '问“哪个是假分数”要有 3 个不同的真分数作错误选项，请把“分母范围”放宽，比如 2 到 9';
    }
    return null;
  },
  generate(params, random) {
    return CONCEPTS[pick(random, list(params, 'concepts'))]!.make(params, random);
  },
};
