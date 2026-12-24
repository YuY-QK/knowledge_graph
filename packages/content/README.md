# 自带的内容

小学数学 12 册、297 个知识点和它们的题目、插图，整理自开源项目《中国 K12 数学知识图谱》（cn-math-taxonomy）：<https://github.com/xiaoyang111222/cn-math-taxonomy>，作者 xiaoyang111222，提交 `886f68d`（2026-12-23）。

**许可是 CC BY-NC 4.0**（原文见 `LICENSE`）：可以改、可以分享，要写明来源，**不能用来赚钱**。这个目录里的 `nodes.json`、`questions.json`、`varied.json`、`figures.json` 都按它来，和仓库里别的部分分开算。

- `nodes.json`：名字、单元、说明、例题、要点、要先会的。自动题型（`quizzes`）和操作台（`lab`）是我们配的。
- `questions.json`：写好的练习，按知识点分。
- `varied.json`：上面那些练习里能换数的 509 道，改成每次换数的写法，按题的编号记。
- `more.json`：我们自己加的 259 道练习，给 20 个换数没有意义的知识点（方位、图形、概念）轮着出，不是原项目的。
- `figures.json`：题目里的图。
- `labs.json`：操作台的目录，页面本身在 `apps/web/labs`，是另一个项目，MIT 许可。

## 和原项目不一样的地方

- 只取了小学数学；每个知识点拿一道基础题当例题，其余当练习。
- 前置只留下最近的一层；册内的先后按单元排，综合与实践放在它用到的单元后面。
- 50 个知识点沿用我们以前的编号，免得已有的学习记录对不上。
- 去掉了 10 张画错或看不清的图；“放大与缩小”的比改成人教版“新的 : 原来的”写法；有几道说得不清楚的题改了几个字。
- 509 道练习的数改成每次换一组，解析跟着变；少数换了问法（如第二道单位换算改成反过来问）。
- 图里的颜色换成了应用自己的，坐标留一位小数。原图的填色很淡，都加深了；写着“红”“白”“黑”的球按写的颜色画（`scripts/clean-figure.mjs`）。

题目由原作者用 AI 写成，`more.json` 也是 AI 写的，都没有经过老师审核。

## 重新生成

```bash
node --experimental-strip-types scripts/content-from-taxonomy.mjs <原项目的 data 目录>
node --experimental-strip-types scripts/vary-questions.mjs
```

`more.json` 和原项目无关，改了 `scripts/more-rules.mjs` 以后跑 `node --experimental-strip-types scripts/more-questions.mjs`；加 `--show` 只看不写。

原项目更新以后再跑一次。第二行把能换数的题改成每次换数，推不对的写在 `scripts/vary-rules.mjs`；加 `--show 1,5` 只看一、五年级的样子，不写文件。只读它的 JSON，不运行它的代码。自动题型和操作台的配对沿用现有 `nodes.json` 里的。
