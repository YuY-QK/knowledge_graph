// 知识讲解的写法：一行一栏，“栏目名：内容”。编辑页和 Excel 用同一种
import type { LessonPart } from './content.ts';

/** 栏目名最多几个字 */
export const MAX_PART_TITLE = 8;

export const lessonText = (lesson: readonly LessonPart[] | undefined): string =>
  (lesson ?? []).map(({ title, text }) => `${title}：${text}`).join('\n');

/** 读家长写的讲解。写得不对时说明是第几行、为什么；空着就是没有讲解 */
export function readLesson(written: string): { lesson: LessonPart[]; problem: string | null } {
  const lesson: LessonPart[] = [];
  for (const line of written.split('\n').map((one) => one.trim()).filter(Boolean)) {
    const at = line.search(/[：:]/);
    const [title, text] = at < 0 ? ['', line] : [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    const where = `知识讲解第 ${lesson.length + 1} 行`;
    if (!title) return { lesson, problem: `${where}要写成“栏目名：内容”，如“是什么：……”` };
    if ([...title].length > MAX_PART_TITLE) return { lesson, problem: `${where}的栏目名太长，最多 ${MAX_PART_TITLE} 个字，后面加冒号` };
    if (!text) return { lesson, problem: `${where}“${title}”后面还没有写内容` };
    if (lesson.some((part) => part.title === title)) return { lesson, problem: `知识讲解有两栏都叫“${title}”，合成一栏或换个名字` };
    lesson.push({ title, text });
  }
  return { lesson, problem: null };
}
