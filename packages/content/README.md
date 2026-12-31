# 自带的内容

小学数学 12 册、297 个知识点和它们的题目、插图，整理自开源项目《中国 K12 数学知识图谱》（cn-math-taxonomy）：<https://github.com/xiaoyang111222/cn-math-taxonomy>，作者 xiaoyang111222，提交 `886f68d`（2026-12-23）。

**许可是 CC BY-NC 4.0**（原文见 `LICENSE`）：可以改、可以分享，要写明来源，**不能用来赚钱**。这个目录里的 `nodes.json`、`questions.json`、`varied.json`、`figures.json` 都按它来，和仓库里别的部分分开算。

- `nodes.json`：名字、单元、说明、例题、要点、要先会的。自动题型（`quizzes`）和操作台（`lab`）是我们配的。
- `questions.json`：写好的练习，按知识点分。
- `varied.json`：上面那些练习里能换数的 509 道，改成每次换数的写法，按题的编号记。
- `more.json`：我们自己加的 259 道练习，给 20 个换数没有意义的知识点（方位、图形、概念）轮着出，不是原项目的。
- `figures.json`：题目里的图。
- `themes.json`：星图上每个知识点放在哪一团、家长加的按什么词归、没有先后但有关系的（kin）、隔了一两年再学一次的（again）有哪些（技术设计 5.4），是我们自己写的，不是原项目的。
- `star-map.json`：每颗星在星图上的位置，由 `npm run star-map` 算，不要手改。
- `terms.json`：各科的词表，讲一讲的关键词提示从说明里认这些词（技术设计 5.11），也是我们自己写的。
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

## 科学

`science/` 里是小学科学（教科版）12 册、262 个知识点，也整理自 cn-math-taxonomy，提交 `a95ffba`（2026-12-23），**许可同样是 CC BY-NC 4.0**。原项目对照国家中小学智慧教育平台的目录核过课名；四下、五下、六下的新版还没发行，暂时按现在用的旧版目录，新书出来要再对一遍。

- `science/nodes.json`：都写着 `subject: "science"`。编号是原项目的 `cns_p001` 换成 `sci-p001`，和数学的分开，以后不改。
- `science/questions.json`：每个知识点 3 道选择题，另一道当例题。共 786 道。
- `science/figures.json`：30 张题图。原项目另有 25 道题用了它没放进仓库的照片，题目不看图也能做，这里不带图。
- `science/lessons.json`：知识讲解，一栏一栏讲清楚（是什么、和什么有关、容易弄错……），连同具体的要点和关键词，打开应用时盖过 `nodes.json` 里的。原项目的科学只有一句说明，要点是 8 句通用的话，所以自己补。科学 262 个知识点都有。文字是 AI 照资料写的，主要是原项目的题目解析和它转述的课标条目，**没有对照课本，也没有老师审过**。每一栏的出处在 `science/lesson-sources.json`，加上去的安全提醒和生活常识标成 `tixing`（没有单独的出处）。
- `science/lesson-sources.json`：上面每一栏的出处，`npm run check:content` 查有没有漏。除了课标条目和原项目的题目解析，别的网页只看过搜索结果里的摘句，没打开整页。
- `lessons.json`、`lesson-sources.json`：数学的知识讲解和出处，写法一样，只是没有要点（数学的要点本来就具体，用 `nodes.json` 的）。297 个知识点都有，少一个也不通过；讲解里的等式由 `npm run check:content` 逐个验算。没有对照课本，也没有老师审过。自己算得出来的标成 `suan`，通行说法、没单独查出处的标成 `tong`。
- `science/labs.json`：“做”这一步打开的 PhET 仿真实验，是我们自己配的，不是原项目的。16 个仿真实验、25 个操作台，每个写定版本号和直接打开第几页，`node` 是给哪个知识点用。仿真实验的许可也是 CC BY-NC 4.0，文件不放在仓库里，第一次打开时从 PhET 网站下载（技术设计 3.8）。

和原项目不一样的地方：只取一到六年级；前置只留必须先会的，没有时用同一单元的上一课；「」换成“”。

原题有 4 道说得不准确或过时，换成了我们写的（生成脚本里的 `REPLACED`，写着原因）：sci-p178 的例题、sci-p181-3、sci-p213-2、sci-p221-1。

其中 262 道的选项是我们重写的（`scripts/science-options.mjs`，2026-12-29）：原来答案写得完整、错误选项只有几个字，孩子挑最长的就能蒙对。10 道连解析一起改了。另有 5 道的题目单独看不懂（只说“这个实验”，或前后接不上），也在那里改写。现在 786 道里只挑最长的，能对 37%（原来 59%，随便猜 25%）；答案比别的选项长一半以上、又多出 3 个字以上的，`npm run check:content` 不让通过。

题目由原作者用 AI 写成，重写的选项也是 AI 写的，都没有经过老师审核。

重新生成：

```bash
node --experimental-strip-types scripts/science-from-taxonomy.mjs <原项目的 data 目录>
```

只读它的 JSON，不运行它的代码。重写的选项会自动套上；只改了 `scripts/science-options.mjs` 时，跑 `node scripts/science-options.mjs` 就行，不需要原项目。改了 `science/labs.json` 里配给哪个知识点，也要重新生成一次；`npm run check:content` 会查对不对得上。

## 英语

`english/` 是我们自己写的，不来自 cn-math-taxonomy（它的五年级上册还是旧课本的内容）。照人教版 2024 年新教材，现在有五年级上册全部 6 个单元。

- `english/nodes.json`：知识点，连同单词、句子、短文、小表格、讲解、要点和关键词。单词、音标和“要会拼”照课本词汇表，中文意思有的改短了；例句和短文自己写。
- `english/questions.json`：写好的题。单词和句子的题自动出，不写在这里。`say` 是要读的，`passage` 是要读的短文。
- `english/lesson-sources.json`：讲解每一栏的出处。

没有老师审过。教材扫描件、原书的题目和插图不放进仓库：仓库是公开的。

加一个单元：照已有的单元写 `nodes.json` 和 `questions.json`，在 `themes.json` 的 `english` 里把新知识点归到主题，跑 `npm run star-map` 给它们找位置，在 `terms.json` 里补上用到的词，再跑 `npm run check:content`，它会把每个词、每句话能出的题都验一遍，并提醒有几条还没合成声音（合成见 `scripts/voices/README.md`）。不用写代码。

## 语文

`chinese/` 照人教版（统编）2026 年秋季五年级上册。8 个单元、25 课，81 个知识点。

- `chinese/nodes.json`：知识点，连同要写的字（`chars`）、词语（`phrases`）、要背的诗文（`recite`）、讲解。诗文是古人写的，词语的意思和讲解自己写。
- `chinese/questions.json`：写好的题。字、词语和诗句的题自动出，不写在这里。
- `chinese/hanzi.json`：要写的字的笔画，只放用到的字。来自 [Make Me a Hanzi](https://github.com/skishore/makemeahanzi)，经 hanzi-writer-data 2.0.1 整理，**许可是 Arphic Public License**，不是 CC BY-NC；原文见 `apps/web/public/licenses.txt`。
- `chinese/lesson-sources.json`：讲解每一栏的出处。

目录照公开的电子课本目录核对过；要写的字只核对了第 1、2 课，其余照教辅，诗句和标点照常见版本，都没有和课本逐字核对，也没有老师审过。现代课文的原文、教辅的题目不放进仓库。
