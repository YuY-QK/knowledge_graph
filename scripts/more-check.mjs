// 检查多备的题：编号是不是这个知识点的，有没有解析，和别的题重不重复，够不够轮着出，解析里的算式对不对。
import { wrongEquation } from './vary-check.mjs';

/** 只有固定题的知识点，连原来的一共至少要有这么多道：默认一次 3 道，能连着四次不一样 */
export const ENOUGH = 12;

export function moreProblems(questions, more) {
  return Object.entries(more).flatMap(([node, list]) => {
    if (!questions[node]) return [`${node}：多备了题，没有这个知识点`];
    const problems = [];
    const seen = new Set(questions[node].map(({ prompt, answer }) => `${prompt}\n${answer}`));
    for (const { id, prompt, answer, hint } of list) {
      const key = `${prompt}\n${answer}`;
      if (!id.startsWith(`${node}-`)) problems.push(`${id}：编号不是 ${node} 的`);
      if (seen.has(key)) problems.push(`${id}：和别的题一样`);
      seen.add(key);
      if (!hint?.trim()) problems.push(`${id}：没有解析`);
      const bad = wrongEquation(hint ?? '');
      if (bad) problems.push(`${id}：解析里的算式不对：${bad}`);
    }
    if (seen.size < ENOUGH) problems.push(`${node}：一共才 ${seen.size} 道，不够轮着出`);
    return problems;
  });
}
