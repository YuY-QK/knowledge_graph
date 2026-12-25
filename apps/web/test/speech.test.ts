import { expect, it } from 'vitest';
import { speakable } from '../src/usecases/speech.ts';

it.each([
  ['9 − 5 = （ ）', '9 减 5 等于 几'],
  ['−3 + 5 = ？', '负3 加 5 等于 ？'],
  ['8 + (−4) = ？', '8 加 (负4) 等于 ？'],
  ['5 − (−3)', '5 减 (负3)'],
  ['正确答案是 −{1/2}', '正确答案是 负2分之1'],
  ['(3) − 5', '(3) 减 5'],
])('%s 读作“%s”', (text, spoken) => expect(speakable(text)).toBe(spoken));
