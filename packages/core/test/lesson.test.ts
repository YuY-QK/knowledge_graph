import { describe, expect, it } from 'vitest';
import { lessonText, readLesson } from '../src/index.ts';

describe('知识讲解的写法', () => {
  it('写成文字再读回来一样，内容里的冒号不算', () => {
    const lesson = [{ title: '是什么', text: '两种：甲和乙。' }, { title: '容易弄错', text: '8:30 不是 8 点。' }];
    expect(readLesson(lessonText(lesson))).toEqual({ lesson, problem: null });
    expect(readLesson('\n 是什么 : 一句话 \n\n')).toEqual({ lesson: [{ title: '是什么', text: '一句话' }], problem: null });
    expect(readLesson(lessonText(undefined))).toEqual({ lesson: [], problem: null });
  });

  it('写得不对时说清楚是第几行', () => {
    expect(readLesson('是什么：好\n没有名字').problem).toContain('第 2 行');
    expect(readLesson('这个栏目名实在是太长了：好').problem).toContain('太长');
    expect(readLesson('是什么：').problem).toContain('还没有写内容');
    expect(readLesson('是什么：甲\n是什么：乙').problem).toContain('两栏都叫');
  });
});
