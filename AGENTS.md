# 知识星图 AI 协作约定

本文件是项目级入口，只定义本项目的文档路由、技能和命令。通用的协作方式见全局规则（由 agent-kit 安装在用户目录）；业务规则、功能设计和技术方案写在下面的权威文档里，不在本文件复制。

## 项目简介

给自家孩子用的知识地图，数学（人教版）、科学（教科版）、英语（人教版）和语文（人教版）：网页应用，iPad 离线复习，数据经 Cloudflare 在几台设备间同步。用户不写代码，用中文沟通。当前阶段见 `docs/progress.md`。

## 文档路由

如果有 `docs/HANDOFF.md`，最先读它。开始工作前先读 `docs/progress.md`，再按任务读最少且必要的资料：

- 产品范围、页面功能（P00 到 P24）、规则和验收标准：`docs/PRD_v1.0.md`
- 第一版不做的功能：`docs/REQUIREMENT_POOL.md`
- 颜色、字号、组件清单：`docs/UI_DESIGN_SYSTEM_v1.0.md`；样式参考 `docs/UI_COMPONENTS_v1.0.html`
- 内容录入、模板和导入的规则：PRD 的 6.8、P17、P18、P22、P23；实现在技术设计 3.6、3.7
- 技术方案、数据结构、流程图、接口：`docs/TECH_DESIGN_v1.0.md`
- 已批准的技术决策：`docs/ADR_*.md`
- 每颗星放在星图哪一团、归类原则：`docs/STAR_MAP_TOPICS_v0.1.md`
- 题型和插图清单、分批计划：`docs/QUESTION_TYPES_v1.0.md`
- 用户在真机上照着试的清单：`docs/DEVICE_TRIAL_CHECKLIST_v1.0.md`
- 语文五上的方案：`docs/CHINESE_PLAN_v0.1.md`
- 里程碑、模型分配、风险：`docs/DEVELOPMENT_PLAN_v1.0.md`
- 分层、命名和不变量：`docs/AI_RULES.md`
- 交互和文案参考：`docs/MVP_PROTOTYPE_v0.3.html`（只参考规则和文案，代码不照搬）

文档之间冲突时：产品以 PRD 为准，技术以技术设计为准。

## 技能

通用技能由 agent-kit 安装。拆分子线程时按 `orchestrate` 技能执行，各阶段用什么模型见开发计划第 6 节。

## 内容由用户提供

自带内容用开源的 cn-math-taxonomy 小学数学 297 个、小学科学 262 个知识点，由脚本生成（见 `packages/content/README.md`），不要逐册、逐个手写。科学的“做”用 PhET 仿真实验，也是 CC BY-NC 4.0。英语自带的是自己写的，照用户给的课本资料来：单词、句型、语法点以课本为准，例句和题目自己写；加一册只加 `packages/content/english/` 里的资料（技术设计 5.12）。语文也照课本自己写，放在 `packages/content/chinese/`（技术设计 5.13），现代课文原文不放进仓库。其他知识点、题目和模板由用户在应用里做或导入。自带内容是 CC BY-NC 4.0，不能用来赚钱，来源说明不能去掉。

## 分支

`main` 正式版，`develop` 日常汇总，`feature/<功能>`、`fix/<问题>` 从 `develop` 分出。合并到 `main` 或改动 `gh-pages` 之前必须问用户。

## 项目命令

- 安装：`npm ci`
- 全部检查（类型、分层、样式、测试、构建）：`npm run check`
- 构建：`npm run build`
- 只查知识点资料和题目：`npm run check:content`
- 自带的知识点加了以后，给它们在星图上找位置：`npm run star-map`（先在 `themes.json` 里归类，技术设计 5.4）
- 自带的英语、语文加了内容以后，合成朗读的声音：照 `scripts/voices/README.md`
- 单元测试：`npm test`
- 本机开发：`npm run dev`；本机版服务：`npm start`；本机模拟 Cloudflare：`npm run dev:cloudflare`
- 页面检查（输出文字结论）：`npm run e2e`

仓库是公开的：不提交孩子的真实信息、试用记录、域名、账号和密钥。
