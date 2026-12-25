import type { Question, Random } from '@kg/core';
import { choices, wrong } from '../../options.ts';
import { shuffle } from '../../random.ts';
import type { Concept } from './types.ts';

const COLOURS = ['红', '黄', '蓝', '绿', '白'];

/** 几种颜色的球，个数各不相同，从多到少排 */
function box(random: Random, kinds: number) {
  const colours = shuffle(random, COLOURS);
  const counts = shuffle(random, [1, 2, 3, 4, 5, 6, 7, 8]).slice(0, kinds).sort((a, b) => b - a);
  const balls = counts.map((count, i) => ({ colour: `${colours[i]!}球`, count }));
  const text = shuffle(random, balls).map(({ colour, count }) => `${count} 个${colour}`);
  return { balls, absent: `${colours[kinds]!}球`, story: `盒子里有 ${text.slice(0, -1).join('、')}和 ${text.at(-1)!}，任意摸出一个，` };
}

const ask = (random: Random, prompt: string, answer: string, wrongs: { colour: string; mistake: string; hint: string }[]): Question =>
  choices(random, { prompt, answer, wrongs: wrongs.map((w) => wrong(w.colour, w.mistake, w.hint)), fill: () => answer, spare: () => answer });

export const chanceConcepts: Record<string, Concept> = {
  'chance-most': {
    label: '哪种可能性最大',
    make(_, random) {
      const { balls, absent, story } = box(random, 3);
      return ask(random, `${story}摸到哪种球的可能性最大？`, balls[0]!.colour, [
        ...balls.slice(1).map(({ colour }) => ({ colour, mistake: 'not-compared', hint: '哪种球的个数最多，摸到它的可能性就最大' })),
        { colour: absent, mistake: 'not-in-box', hint: `盒子里没有${absent}，不可能摸到` },
      ]);
    },
  },
  'chance-least': {
    label: '哪种可能性最小',
    make(_, random) {
      const { balls, story } = box(random, 4);
      return ask(random, `${story}摸到哪种球的可能性最小？`, balls[3]!.colour, balls.slice(0, 3).map(({ colour }) => ({ colour, mistake: 'not-compared', hint: '哪种球的个数最少，摸到它的可能性就最小' })));
    },
  },
  'chance-never': {
    label: '哪种不可能摸到',
    make(_, random) {
      const { balls, absent, story } = box(random, 3);
      return ask(random, `${story}不可能摸到哪种球？`, absent, balls.map(({ colour }) => ({ colour, mistake: 'not-in-box', hint: `盒子里有${colour}，就有可能摸到` })));
    },
  },
};
