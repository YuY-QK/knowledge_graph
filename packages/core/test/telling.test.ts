import { describe, expect, it } from 'vitest';
import { MAX_KEYWORDS, sampleTelling, splitKeywords, tellingKeywords } from '../src/index.ts';

const node = (more = {}) => ({ title: '通分', summary: '会把异分母分数化成分母相同的分数，公分母常用最小公倍数。', example: '', keyPoints: [], ...more });
const TERMS = ['分母', '公分母', '异分母', '通分', '倍数', '最小公倍数', '根', '茎', '叶', '口算'];

describe('关键词提示', () => {
  it('按出现的先后；先认长的，里面的短词不再认；名字里有的不算', () => {
    expect(tellingKeywords(node(), TERMS)).toEqual(['异分母', '分母', '公分母', '最小公倍数']);
  });
  it('一个字的只认并列着写的', () => {
    expect(tellingKeywords(node({ summary: '根据样子说出根、茎、叶等部分。' }), TERMS)).toEqual(['根', '茎', '叶']);
    expect(tellingKeywords(node({ summary: '根据样子来分。' }), TERMS)).toEqual([]);
  });
  it('说明里不够，再看例题的解释，题目本身不看；还没有才看要点', () => {
    const more = { summary: '会算。', example: '根、茎是什么？\n答案：3\n先看分母。', keyPoints: ['能口算'] };
    expect(tellingKeywords(node(more), TERMS)).toEqual(['分母', '口算']);
    expect(tellingKeywords(node({ ...more, summary: '异分母、公分母。' }), TERMS)).toEqual(['异分母', '公分母', '分母']);
  });
  it('最多几个；家长写了就全用家长的', () => {
    const words = ['甲一', '乙二', '丙三', '丁四', '戊五', '己六'];
    expect(tellingKeywords(node({ summary: words.join('，') }), words)).toHaveLength(MAX_KEYWORDS);
    expect(tellingKeywords(node({ keywords: words }), TERMS)).toEqual(words);
    expect(tellingKeywords(node({ keywords: [] }), TERMS)).toContain('公分母');
  });
  it('拆开家长写的', () => expect(splitKeywords(' 分母、公分母，分母\n 约分；')).toEqual(['分母', '公分母', '约分']));
});

describe('参考讲解', () => {
  it('说明加例题，一段一行；写给做题用的话去掉', () => {
    expect(sampleTelling(node({ example: '5 可以分成 2 和几？（用数字作答）\n答案：3\n2 和 3 合起来是 5' }))).toBe(
      '学「通分」，就是要会把异分母分数化成分母相同的分数，公分母常用最小公倍数。\n举个例子：5 可以分成 2 和几？答案是 3。2 和 3 合起来是 5。',
    );
  });
  it('说明不是“会……”开头的，换一种说法；答案本身带“是”的不重复', () => {
    expect(sampleTelling(node({ summary: '两个数合起来是十', example: '底面什么样？\n答案：是完全相同的圆' }))).toBe('「通分」是这样的：两个数合起来是十。\n举个例子：底面什么样？答案是完全相同的圆。');
    expect(sampleTelling(node({ summary: '', example: '对吗？\n答案：是的' }))).toBe('举个例子：对吗？是的。');
  });
  it('有知识讲解的，一栏说一段，容易弄错的说明白；关键词也从里面找', () => {
    const lesson = [{ title: '是什么', text: '两个数的分母不一样。' }, { title: '容易弄错', text: '别忘了分子。' }];
    expect(sampleTelling(node({ lesson }))).toBe('两个数的分母不一样。\n容易弄错的是：别忘了分子。');
    expect(sampleTelling(node({ lesson, telling: '我来讲。' }))).toBe('我来讲。');
    expect(tellingKeywords(node({ summary: '会算。', lesson }), TERMS)).toEqual(['分母']);
  });
  it('没有说明也没有例题就没有；家长写了就用家长的', () => {
    expect(sampleTelling(node({ summary: '' }))).toBe('');
    expect(sampleTelling(node({ telling: '我来讲。' }))).toBe('我来讲。');
  });
});
